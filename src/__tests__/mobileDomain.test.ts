/**
 * Testy domenowe aplikacji mobilnej: generator kalendarza ICS, silnik zmian,
 * format pliku .shiftflow / .mspdion i pomocniki dat.
 *
 * Uruchomienie: `bun run test`
 * Testy są celowo bez frameworka — używają wbudowanego runnera Bun.
 */
import { buildIcsCalendar } from "../utils/calendarIcs";
import { diffEntries, diffEntryFields, buildRevisionFromDiff, buildEntryChangeMarkers } from "../utils/changeLog";
import { createScheduleContent, parseScheduleFile } from "../utils/scheduleFormat";
import { buildAgendaForWeek, fromIsoDate, getWeekStartIso, resolveEntryDate, getIsoWeekNumber, addDaysIso } from "../utils/mobileDates";
import { INITIAL_CONFIG } from "../utils/scheduleUtils";
import { pluralWithCount, pluralPolish } from "../components/mobile/mobileStyles";
import { ScheduleEntry } from "../types";

let failures = 0;
function check(name: string, cond: boolean, extra?: unknown): void {
  if (cond) console.log(`  ok  ${name}`);
  else { failures++; console.log(`FAIL  ${name}`, extra ?? ""); }
}

const config = { ...INITIAL_CONFIG, employeeName: "Anna Kowalska", title: "GRAFIK 2025-2026" };

const base = (over: Partial<ScheduleEntry> = {}): ScheduleEntry => ({
  id: "e1", day: "poniedziałek", startTime: "08:00", endTime: "09:00",
  subject: "Zuzanna Nowak", room: "szkoła", location: "Capitol",
  therapy: "t. pedagogiczna", orderType: "zlecenie", orderName: "zlec. Lepsze Jutro",
  funding: ["PFRON", "DZIENNY"], institution: "Szkoła", createdAt: 1, ...over,
});

console.log("\n== ICS ==");
const cal = buildIcsCalendar({ config, entries: [
  base(),
  base({ id: "e2", day: "środa", subject: "WOKRO grupa", startTime: "10:00", endTime: "11:30" }),
  base({ id: "e3", day: "piątek", subject: "Jednorazowe", date: "2026-03-13" }),
], fromIso: "2026-03-09", toIso: "2026-06-30", includeReminder: true });

check("BEGIN/END VCALENDAR", cal.content.startsWith("BEGIN:VCALENDAR\r\n") && cal.content.trimEnd().endsWith("END:VCALENDAR"));
check("CRLF line endings", cal.content.includes("\r\n"));
check("3 events", cal.eventCount === 3, cal.eventCount);
check("3 VEVENTs", (cal.content.match(/BEGIN:VEVENT/g) || []).length === 3);
check("3 UID unique", new Set(cal.content.match(/UID:(.*)/g)).size === 3);
check("monday RRULE MO", cal.content.includes("RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20260630T235959"), cal.content.match(/RRULE.*/g));
check("wednesday RRULE WE", cal.content.includes("BYDAY=WE"));
check("friday = single event (no RRULE)", (cal.content.match(/BYDAY=FR/g) || []).length === 0);
check("dated DTSTART", cal.content.includes("DTSTART:20260313T080000"));
check("VALARM present", (cal.content.match(/BEGIN:VALARM/g) || []).length === 3);
check("TRIGGER -PT60M", (cal.content.match(/TRIGGER:-PT60M/g) || []).length === 3);
check("DTSTAMP UTC", /DTSTAMP:\d{8}T\d{6}Z/.test(cal.content));
check("Polish diacritics kept UTF-8", cal.content.includes("Zuzanna Nowak") && cal.content.includes("Za 60 min"));
// Tresc wydarzenia nie zawiera juz danych rozliczeniowych, wiec escapujemy
// to, co faktycznie zostaje w pliku: LOCATION laczy miejsce i typ zajec przecinkiem.
const unfolded = cal.content.replace(/\r\n /g, "");
check("escapes comma in LOCATION", unfolded.includes("Capitol\\, szko\u0142a"), unfolded.match(/LOCATION:.*/)?.[0]);
check("brak danych rozliczeniowych w .ics",
  !unfolded.includes("Rozliczenie:") && !unfolded.includes("Finansowanie:") && !unfolded.includes("Instytucja:"),
  unfolded.match(/DESCRIPTION:.*/)?.[0]);
check("brak oznaczenia \u017ar\u00f3d\u0142a w .ics", !unfolded.includes("\u0179\u006fr\u00f3d\u0142o"));
// line folding <=75 octets
const overLong = cal.content.split("\r\n").filter(l => new TextEncoder().encode(l.replace(/^ /, "")).length > 75);
check("all lines <= 75 octets", overLong.length === 0, overLong.slice(0, 3));
check("filename", cal.filename === "grafik_anna_kowalska_2026-03-09.ics", cal.filename);

console.log("\n== diff ==");
const before = [base(), base({ id: "e2", day: "wtorek", startTime: "13:00", endTime: "14:00", subject: "WOKRO" })];
const after = [base({ startTime: "09:00" }), base({ id: "e2", day: "wtorek", startTime: "13:00", endTime: "14:00", subject: "WOKRO" })];
const d = diffEntries(before, after);
check("1 modified", d.length === 1 && d[0].kind === "modified", d);
check("field startTime before/after", d[0].fields[0].field === "startTime" && d[0].fields[0].before === "08:00" && d[0].fields[0].after === "09:00");
const d2 = diffEntries(before, [after[0]]);
check("modified + removed", d2.length === 2 && d2.some(x => x.kind === "removed" && x.entryId === "e2"), d2);
const d3 = diffEntries(before, [...after, base({ id: "e9" })]);
check("added detected", d3.some(x => x.kind === "added" && x.entryId === "e9"));
check("reorder = no diff", diffEntries(before, [before[1], before[0]]).length === 0);
check("unchanged = no diff", diffEntries(before, before).length === 0);
check("added entry: no field list (noise-free)", diffEntries([], [base({ date: "2026-03-09" })])[0].fields.length === 0);
check("added entry keeps date for display", diffEntries([], [base({ date: "2026-03-09" })])[0].date === "2026-03-09");
check("removed entry: no field list", diffEntries([base()], [])[0].kind === "removed" && diffEntries([base()], [])[0].fields.length === 0);
check("diffEntryFields detects date field", diffEntryFields(base(), base({ date: "2026-03-09" })).some(f => f.field === "date" && f.after === "09.03.2026"));

const rev = buildRevisionFromDiff({ author: "Koordynator", action: "edit", entriesBefore: before, entriesAfter: after });
check("revision summary", rev?.summary === "zmieniono 1", rev?.summary);
check("revision has changes", (rev?.changes?.length || 0) === 1);
check("null when nothing changed", buildRevisionFromDiff({ author: "x", action: "save", entriesBefore: before, entriesAfter: before }) === null);
const markers = buildEntryChangeMarkers(rev ? [rev] : []);
check("markers keyed by entryId", markers.has("e1") && markers.get("e1")?.revision.author === "Koordynator");

console.log("\n== format roundtrip (1.1 -> 1.0 compat) ==");
const content = createScheduleContent(config, [base({ date: "2026-03-09" })], {
  lastModifiedBy: "Anna", lastModifiedAt: "2026-03-01T10:00:00.000Z", publishedAt: "2026-03-01T10:00:00.000Z", publishCount: 3, revisions: rev ? [rev] : [],
});
const parsed = JSON.parse(content);
check("format SHIFTFLOW_SCHEDULE", parsed.format === "SHIFTFLOW_SCHEDULE");
check("version 1.1", parsed.version === "1.1");
const back = parseScheduleFile(content);
check("roundtrip ok", back.success && (back.entries?.length ?? 0) === 1 && back.entries?.[0].date === "2026-03-09");
check("publishedAt kept", back.publishedAt === "2026-03-01T10:00:00.000Z" && back.publishCount === 3);
check("revisions kept", back.revisions?.length === 1 && back.revisions[0].changes?.length === 1);
const legacy = parseScheduleFile(JSON.stringify({ format: "MSPDION_SCHEDULE", version: "1.0", config, entries: [base()] }));
check("legacy 1.0 opens", legacy.success && (legacy.entries?.length ?? 0) === 1 && legacy.entries?.[0].date === undefined);
const legacyRevs = parseScheduleFile(JSON.stringify({ config, entries: [base()], revisions: [{ id: "r1", author: "A", timestamp: "2026-01-01T00:00:00Z", summary: "s", action: "add" }] }));
check("legacy revisions normalized", legacyRevs.revisions?.length === 1 && legacyRevs.revisions[0].action === "add");
check("raw array accepted", parseScheduleFile(JSON.stringify([base()])).entries?.length === 1);
check("garbage rejected", parseScheduleFile("{{").success === false);

console.log("\n== dates ==");
check("2026-03-09 is Monday", getWeekStartIso("2026-03-09") === "2026-03-09");
check("Sunday rolls back to Monday", getWeekStartIso("2026-03-15") === "2026-03-09", getWeekStartIso("2026-03-15"));
check("Friday is own start", getWeekStartIso("2026-03-13") === "2026-03-09");
check("ISO week number", getIsoWeekNumber("2026-03-09") === 11, getIsoWeekNumber("2026-03-09"));
check("addDays across DST-ish boundary", addDaysIso("2026-02-28", 1) === "2026-03-01", addDaysIso("2026-02-28", 1));
check("resolve pattern entry to monday", resolveEntryDate(base(), "2026-03-09") === "2026-03-09");
check("resolve keeps own date", resolveEntryDate(base({ date: "2026-04-01" }), "2026-03-09") === "2026-04-01");
const agenda = buildAgendaForWeek([base(), base({ id: "e2", day: "czwartek", subject: "Wtorek?" })], "2026-03-09");
check("agenda has 5 days", agenda.length === 5);
check("agenda monday has 1", agenda[0].entries.length === 1 && agenda[0].day === "poniedziałek");
check("agenda thursday has 1", agenda[3].entries.length === 1);
check("agenda tuesday empty", agenda[1].entries.length === 0);
check("agenda sorted by time", (() => {
  const day = buildAgendaForWeek([base({ id: "b", startTime: "12:00", endTime: "13:00" }), base({ id: "a", startTime: "08:00", endTime: "09:00" })], "2026-03-09")[0];
  return day.entries[0].id === "a";
})());

console.log("\n== validTo/validFrom in DD.MM.RRRR (regresja) ==");
const cfg2 = { ...config, validFrom: "01.09.2025", validTo: "30.06.2026" };
const cal2 = buildIcsCalendar({ config: cfg2, entries: [base()], includeReminder: true });
const until = cal2.content.match(/UNTIL=(\d{8})T/)?.[1];
check("UNTIL from validTo (2026-06-30)", until === "20260630", until);
const dtstart2 = cal2.content.match(/DTSTART:(\d{8})T/)?.[1];
check("DTSTART from validFrom (2025-09-01, pon)", dtstart2 === "20250901", dtstart2);
const cal3 = buildIcsCalendar({ config: { ...config, validFrom: "", validTo: "" }, entries: [base()], fromIso: "2026-10-05" });
check("fallback: +10 months from given fromIso", cal3.content.includes("UNTIL=20270805T235959"), cal3.content.match(/UNTIL=(\d{8})/)?.[1]);
const cal4 = buildIcsCalendar({ config: { ...config, validFrom: "01.09.2025", validTo: "30.06.2026" }, entries: [base()], fromIso: "2026-03-09" });
check("explicit fromIso overrides validFrom", cal4.content.match(/DTSTART:(\d{8})T/)?.[1] === "20260309", cal4.content.match(/DTSTART:(\d{8})T/)?.[1]);
check("explicit fromIso still capped by validTo", cal4.content.includes("UNTIL=20260630T235959"), cal4.content.match(/UNTIL=(\d{8})/)?.[1]);
const cal5 = buildIcsCalendar({ config: { ...config, validFrom: "01.09.2025" }, entries: [base()] });
check("no validTo -> capped at 60 weeks", !!cal5.content.match(/UNTIL=\d{8}T235959/));


console.log("\n== polska odmiana po liczebniku ==");
check("1 -> wersja", pluralWithCount(1, "wersja", "wersje", "wersji") === "1 wersja");
check("2 -> wersje", pluralWithCount(2, "wersja", "wersje", "wersji") === "2 wersje");
check("4 -> wersje", pluralWithCount(4, "wersja", "wersje", "wersji") === "4 wersje");
check("5 -> wersji", pluralWithCount(5, "wersja", "wersje", "wersji") === "5 wersji");
check("12 -> wersji (nie '12 wersje')", pluralWithCount(12, "wersja", "wersje", "wersji") === "12 wersji");
check("14 -> wersji", pluralWithCount(14, "wersja", "wersje", "wersji") === "14 wersji");
check("22 -> wersje", pluralWithCount(22, "wersja", "wersje", "wersji") === "22 wersje");
check("25 -> wersji", pluralWithCount(25, "wersja", "wersje", "wersji") === "25 wersji");
check("0 -> formy wielokrotnej", pluralWithCount(0, "zmiana", "zmiany", "zmian") === "0 zmian");
check("1 nowa zmiana", pluralWithCount(1, "nowa zmiana", "nowe zmiany", "nowych zmian") === "1 nowa zmiana");
check("3 nowe zmiany", pluralWithCount(3, "nowa zmiana", "nowe zmiany", "nowych zmian") === "3 nowe zmiany");
check("7 nowych zmian", pluralWithCount(7, "nowa zmiana", "nowe zmiany", "nowych zmian") === "7 nowych zmian");
check("zwraca sam rzeczownik", pluralPolish(1, "dzień", "dni", "dni") === "dzień");


console.log("\n== RFC 5545: dlugosc i format wartosci (regresja) ==");
// Poprzedni test uzywal `includes()` i przepuscil blad: "UNTIL=20260630T235959"
// jest podciągiem błędnego "UNTIL=20260630T2359590000". Teraz sprawdzamy dokladnie.
const strict = buildIcsCalendar({ config, entries: [base()], fromIso: "2026-03-09", toIso: "2026-06-30" });
const untilLine = strict.content.match(/UNTIL=[^\r\n]*/)?.[0] ?? "";
check("UNTIL ma dokladnie 15 znakow po 'UNTIL='", untilLine === "UNTIL=20260630T235959", untilLine);
check("brak nadmiarowych zer w UNTIL", !/UNTIL=\d{8}T\d{7,}/.test(strict.content), strict.content.match(/UNTIL=\d+T\d+/)?.[0]);

const noValidTo = buildIcsCalendar({ config: { ...config, validFrom: "", validTo: "" }, entries: [base()], fromIso: "2026-09-14" });
const until2 = noValidTo.content.match(/UNTIL=([^\r\n]*)/)?.[1] ?? "";
check("UNTIL bez validTo tez poprawny", /^\d{8}T\d{6}$/.test(until2), until2);

// Wszystkie znaczniki czasu w pliku musza miec dokladnie 15 znakow.
const allStamps = [...strict.content.matchAll(/(?:DTSTART|DTEND|UNTIL):(\S+)/g)].map((m) => m[1]);
check("kazdy znacznik czasu ma 15 znakow", allStamps.length > 0 && allStamps.every((v) => /^\d{8}T\d{6}$/.test(v)), allStamps.filter((v) => !/^\d{8}T\d{6}$/.test(v)));

// Plik dostarczony przez uzytkownika: 13 wpisow tygodniowych, bez validTo.
const realConfig = { ...INITIAL_CONFIG, employeeName: "Anna Nowak", title: "GRAFIK NA ROK SZKOLNY 2025-2026", validFrom: "17.09.2026" };
const realEntries = Array.from({ length: 13 }, (_, i) => base({ id: `entry-${i}`, day: (["poniedziałek","wtorek","środa","czwartek","piątek"] as const)[i % 5] }));
const real = buildIcsCalendar({ config: realConfig, entries: realEntries, fromIso: "2026-09-14" });
check("13 wydarzen z pliku uzytkownika", real.eventCount === 13, real.eventCount);
check("plik uzytkownika: brak bledow formatu",
  [...real.content.matchAll(/(?:DTSTART|DTEND|UNTIL):(\S+)/g)].every((m) => /^\d{8}T\d{6}$/.test(m[1])));
check("plik uzytkownika: 5 dni powtarzania", new Set(real.content.match(/BYDAY=\w+/g)).size === 5);


console.log("\n== wyrównanie tygodnia w serii RRULE (regresja) ==");
// validFrom bywa dowolnym dniem tygodnia. Gdy jest np. czwartkiem, kolejne
// wystapienia liczone jako `validFrom + numer dnia` wypadaly w zly dzien:
// `BYDAY=WE` dostawal DTSTART w sobotę i kalendarz pomijal pierwszy tydzien.
const dni = ["poniedziałek","wtorek","środa","czwartek","piątek"] as const;
const kod = ["MO","TU","WE","TH","FR"] as const;

function sprawdzWyrownanie(ics: string, label: string): void {
  // RRULE wstawiamy PO DTSTART/DTEND, wiec nie mozemy polegac na kolejnosci
  // wzgledami — parsujemy kazdy blok VEVENT osobno.
  const bloki = ics.split("BEGIN:VEVENT").slice(1);
  let zle = 0;
  let sprawdzonych = 0;

  for (const blok of bloki) {
    const dayCode = blok.match(/BYDAY=(\w\w)/)?.[1];
    const start = blok.match(/DTSTART:(\d{8})T/)?.[1];
    if (!dayCode || !start) continue;

    const iso = `${start.slice(0, 4)}-${start.slice(4, 6)}-${start.slice(6, 8)}`;
    const data = fromIsoDate(iso);
    if (!data) continue;

    sprawdzonych++;
    const oczekiwany = dni[kod.indexOf(dayCode as never)];
    const faktyczny = dni[data.getDay() - 1];
    if (faktyczny !== oczekiwany) zle++;
  }

  check(`${label}: kazda seria DTSTART zgadza sie z BYDAY`,
    sprawdzonych > 0 && zle === 0,
    `${zle} / ${sprawdzonych} niezgodnych`);
}

// Ten sam plik, ktory przyszedl od uzytkownika: validFrom = 17.09.2026 (czwartek).
const realCfg = { ...config, validFrom: "17.09.2026" };
const wpisyR = [
  base({ id: "r1", day: "poniedziałek" }),
  base({ id: "r2", day: "środa" }),
  base({ id: "r3", day: "piątek" }),
];
sprawdzWyrownanie(buildIcsCalendar({ config: realCfg, entries: wpisyR }).content, "validFrom = czwartek");
sprawdzWyrownanie(buildIcsCalendar({ config, entries: wpisyR }).content, "validFrom = brak");
sprawdzWyrownanie(buildIcsCalendar({ config: realCfg, entries: wpisyR, fromIso: "2026-09-21" }).content, "fromIso = poniedzialek");

const realIcs = buildIcsCalendar({ config: realCfg, entries: wpisyR });
check("pierwsze wystapienie to najblizszy poniedzialek", realIcs.content.includes("DTSTART:20260914T"), realIcs.content.match(/DTSTART:\d{8}/)?.[0]);

console.log(failures === 0 ? "\nALL PASS\n" : `\n${failures} FAILURES\n`);
if (failures) process.exit(1);
