/**
 * Alias zgodności wstecznej — używaj `./scheduleFormat` w nowym kodzie.
 */
export {
  SCHEDULE_FORMAT_VERSION as MSPDION_FORMAT_VERSION,
  saveScheduleContent as saveMspdionContent,
  exportToScheduleFile as exportToMspdionFile,
  createScheduleContent as createMspdionContent,
  parseScheduleFile as parseMspdionFile,
  type ScheduleFileFormat as MspdionFileFormat,
  type ScheduleMetadata as MspdionMetadata,
} from './scheduleFormat';
