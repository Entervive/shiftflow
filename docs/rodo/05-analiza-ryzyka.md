# Analiza ryzyka dla Grafik MSPDION

Skala wpływu: 1 niski – 4 bardzo wysoki. Prawdopodobieństwo: 1 rzadkie – 4 częste.  
Ryzyko = wpływ × prawdopodobieństwo (max 16). Akceptowalne: ≤ 6 po środkach.

| ID  | Zagrożenie                                          | Wpływ | Prawd. przed | Środek                                                                           | Prawd. po |                                            Ryzyko po |
| --- | --------------------------------------------------- | ----: | -----------: | -------------------------------------------------------------------------------- | --------: | ---------------------------------------------------: |
| R1  | Wpisanie w grafik imion dzieci / danych zdrowotnych |     4 |            3 | Instrukcja, klauzula w UI, szkolenie                                             |         2 | 8 — **do nadzoru** (procedura + audyt próbek plików) |
| R2  | Wyciek `localStorage` na współdzielonym komputerze  |     3 |            3 | Osobne konta OS, wylogowanie, „usuń dane z przeglądarki”, blokada ekranu         |         1 |                                                    3 |
| R3  | Utrata pliku `.mspdion` / brak kopii                |     2 |            3 | Kopie na dysku sieciowym ADO, procedura zapisu                                   |         2 |                                                    4 |
| R4  | Wysłanie PDF/Excel na prywatną pocztę               |     3 |            3 | Regulamin, szkolenie, DLP jeśli ADO posiada                                      |         2 |                                                    6 |
| R5  | Transfer do zewnętrznego AI                         |     4 |            2 | Funkcja AI usunięta z produkcyjnej wersji aplikacji; brak endpointu i klucza API |         1 |                                                    4 |
| R6  | Atak na serwer webowy (jeśli wystawiony publicznie) |     3 |            2 | Domyślnie localhost; TLS i ograniczenie dostępu przy hostingu                    |         1 |                                                    3 |
| R7  | Podgląd grafiku przez osobę nieuprawnioną (ekran)   |     2 |            3 | Polityka czystego biurka, nie zostawiać otwartej sesji                           |         2 |                                                    4 |
| R8  | Złośliwy plik `.mspdion`                            |     2 |            2 | Parser JSON, otwieranie tylko z zaufanych folderów                               |         1 |                                                    2 |

Ryzyko R1 pozostaje **średnie**: to ryzyko organizacyjne, nie da się go w pełni wyłączyć w wolnych polach tekstowych. ADO powinien okresowo przeglądać próbki grafików.
