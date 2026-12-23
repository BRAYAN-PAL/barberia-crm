/* Script vinculado a una hoja de Google Sheets. Ejecutar configurar() una vez. */
function configurar() {
  var p = PropertiesService.getScriptProperties();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Abre Apps Script desde Extensiones en tu hoja.');
  p.setProperty('SHEET_ID', ss.getId());
  if (!p.getProperty('SENDER_KEY')) p.setProperty('SENDER_KEY', Utilities.getUuid() + Utilities.getUuid());
  if (!p.getProperty('RECEIVER_KEY')) p.setProperty('RECEIVER_KEY', Utilities.getUuid() + Utilities.getUuid());
  var s = ss.getSheetByName('Mensajes') || ss.insertSheet('Mensajes');
  if (!s.getLastRow()) s.appendRow(['id', 'fecha', 'owner', 'nombre', 'mensaje', 'direccion']);
  s.getRange(1,6).setValue('direccion'); // Las filas antiguas se interpretan como Android → PC.
  s.setFrozenRows(1);
  var state = ss.getSheetByName('Estado') || ss.insertSheet('Estado');
  if (!state.getLastRow()) state.appendRow(['owner','dispositivo','recibido','leido','escribiendo_hasta','ultima_actividad']);
  console.log('Clave APK: ' + p.getProperty('SENDER_KEY'));
  console.log('Clave receptor PC: ' + p.getProperty('RECEIVER_KEY'));
}
function sheet_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('Ejecuta configurar() primero.');
  return SpreadsheetApp.openById(id).getSheetByName('Mensajes');
}
function auth_(key, role) {
  var expected = PropertiesService.getScriptProperties().getProperty(role + '_KEY');
  if (!expected || key !== expected) throw new Error('Clave incorrecta.');
}
function valid_(v, re) { return typeof v === 'string' && re.test(v); }
function states_(ss, owner) {
  var s = ss.getSheetByName('Estado'), out = {};
  if (!s || s.getLastRow()<2) return out;
  s.getRange(2,1,s.getLastRow()-1,6).getValues().forEach(function(r) {
    if (owner && r[0] !== owner) return;
    if (!out[r[0]]) out[r[0]] = {};
    out[r[0]][r[1]] = {received:Number(r[2])||1,read:Number(r[3])||1,typingUntil:Number(r[4])||0,lastSeen:Number(r[5])||0};
  });
  return out;
}
function presence_(b, receiver) {
  var ss=SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID'));
  var s=ss.getSheetByName('Estado');
  if (!s) throw new Error('Ejecuta configurar() para crear la pestaña Estado.');
  var batch=receiver?b.states:[b], device=receiver?'pc':'android';
  if (!Array.isArray(batch)||batch.length>100) throw new Error('Estado inválido.');
  var rows=s.getLastRow()>1?s.getRange(2,1,s.getLastRow()-1,6).getValues():[];
  var end=ss.getSheetByName('Mensajes').getLastRow(), now=Date.now();
  batch.forEach(function(x) {
    if(!valid_(x.owner,/^[a-zA-Z0-9-]{20,80}$/)) throw new Error('Owner inválido.');
    var received=Number(x.received),read=Number(x.read);
    if(!Number.isSafeInteger(received)||!Number.isSafeInteger(read)||read<1||received<read||received>end) throw new Error('Confirmación inválida.');
  });
  batch.forEach(function(x){
    var idx=rows.findIndex(function(r){return r[0]===x.owner&&r[1]===device;}), old=idx<0?[]:rows[idx];
    var row=[x.owner,device,Math.max(Number(old[2])||1,x.received),Math.max(Number(old[3])||1,x.read),x.typing===true?now+7000:0,now];
    if(idx<0){idx=rows.length;rows.push(row);}else rows[idx]=row;
    s.getRange(idx+2,1,1,6).setValues([row]);
  });
  SpreadsheetApp.flush();
  return {ok:true};
}
function doGet(e) {
  var q = e.parameter || {}, out;
  try {
    var receiver = q.role === 'receiver';
    auth_(q.key, receiver ? 'RECEIVER' : 'SENDER');
    if (!receiver && !valid_(q.owner, /^[a-zA-Z0-9-]{20,80}$/)) throw new Error('Owner inválido.');
    var after = Number(q.after || 1);
    if (!Number.isSafeInteger(after) || after < 1) throw new Error('Cursor inválido.');
    var s = sheet_(), end = s.getLastRow();
    if (after > end) throw new Error('La hoja cambió: vuelve a conectar.');
    var count = Math.min(500, Math.max(0, end - after));
    var rows = count ? s.getRange(after + 1, 1, count, 6).getValues() : [];
    out = {ok:true, apiVersion:3, serverTime:Date.now(), cursor:after + count, hasMore:after+count<end,
      states:states_(s.getParent(),receiver?null:q.owner), messages:rows.map(function(r,i) {
      return {id:String(r[0]), seq:after+1+i, date:r[1] instanceof Date ? r[1].toISOString() : String(r[1]), owner:String(r[2]), name:String(r[3]), text:String(r[4]), direction:r[5] === 'pc' ? 'pc' : 'android'};
    }).filter(function(m){return receiver||m.owner===q.owner;})};
  } catch(err) { out = {ok:false, error:err.message}; }
  var body = JSON.stringify(out), cb = q.callback;
  if (cb && /^mensajes_cb_[a-zA-Z0-9_]+$/.test(cb))
    return ContentService.createTextOutput(cb + '(' + body + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}
function doPost(e) {
  var lock = LockService.getScriptLock(), out;
  try {
    var b = JSON.parse(e.postData.contents);
    var receiver = b.role === 'receiver';
    auth_(b.key, receiver ? 'RECEIVER' : 'SENDER');
    if(b.action==='presence') {
      lock.waitLock(15000);
      return ContentService.createTextOutput(JSON.stringify(presence_(b,receiver))).setMimeType(ContentService.MimeType.JSON);
    }
    var direction = receiver ? 'pc' : 'android'; // El cliente no puede falsificar el sentido.
    if (!valid_(b.owner, /^[a-zA-Z0-9-]{20,80}$/) || !valid_(b.id, /^[a-zA-Z0-9-]{20,80}$/)) throw new Error('Identificador inválido.');
    if (typeof b.name !== 'string' || !b.name.trim() || b.name.length > 60) throw new Error('Nombre: entre 1 y 60 caracteres.');
    if (typeof b.text !== 'string' || !b.text.trim() || b.text.length > 2000) throw new Error('Mensaje: entre 1 y 2000 caracteres.');
    lock.waitLock(15000);
    var s = sheet_(), last = s.getLastRow();
    var found = last > 1 ? s.getRange(2,1,last-1,1).createTextFinder(b.id).matchEntireCell(true).findNext() : null;
    if (found) {
      var previous = s.getRange(found.getRow(),1,1,6).getValues()[0];
      if (previous[2] !== b.owner || previous[4] !== b.text.trim() || (previous[5] || 'android') !== direction)
        throw new Error('El identificador ya pertenece a otro mensaje.');
    }
    if (!found) {
      // RichTextValue mantiene literalmente =, +, - y @ sin ejecutar fórmulas.
      var row = s.getRange(last+1,1,1,6);
      row.setRichTextValues([[b.id, new Date().toISOString(), b.owner, b.name.trim(), b.text.trim(), direction].map(function(v) {
        return SpreadsheetApp.newRichTextValue().setText(v).build();
      })]);
      SpreadsheetApp.flush();
    }
    out = {ok:true,id:b.id};
  } catch(err) { out = {ok:false,error:err.message}; }
  finally { if (lock.hasLock()) lock.releaseLock(); }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
