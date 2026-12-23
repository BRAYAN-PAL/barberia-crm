export const DEFAULT_REMINDER = 'Hola {{nombre}}, te recordamos tu cita del {{fecha}} en {{barberia}}. ¿Nos confirmas tu asistencia?';
export const SENT_STATES = ['enviado', 'entregado', 'leido'];
export function peruDay(value = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
}
export function reminderDate(value) {
  return value ? new Date(value).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'medium',timeStyle:'short'}) : 'por coordinar';
}
export function renderReminder(body, client, date, business) {
  return body.replaceAll('{{nombre}}',client?.nombre_completo||'').replaceAll('{{barberia}}',business).replaceAll('{{fecha}}',reminderDate(date));
}
export function whatsappPhone(value) {
  let digits=String(value||'').replace(/\D/g,'');
  if(digits.length===9&&digits.startsWith('9'))digits='51'+digits;
  if(digits.startsWith('00'))digits=digits.slice(2);
  return /^[1-9]\d{9,14}$/.test(digits)?digits:null;
}
