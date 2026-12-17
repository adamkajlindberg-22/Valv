// Mappen där kontrollerna lägger skärmbilder och filer de laddar ner. Sätts med KONTROLL_UT, annars en tillfällig mapp.
const fs = require('fs'), os = require('os'), path = require('path');
const ut = (process.env.KONTROLL_UT || path.join(os.tmpdir(), 'styrsam-kontroller')).replace(/\/$/, '') + '/';
for (const m of ['', 'hs', 'n3', 'n4', 'vk']) fs.mkdirSync(ut + m, { recursive: true });
module.exports = ut;
