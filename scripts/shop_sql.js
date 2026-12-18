// Copies the avatar shop list from site/avatar.js into supabase/02_players_reports.sql,
// so the database knows each item's price. Run after changing items or prices:
//   node scripts/shop_sql.js
// then run the SQL file again in Supabase.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'site/avatar.js'), 'utf8'), ctx);
const items = ctx.window.Avatar.LIST;
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const rows = items.map((it) => '  (' + [q(it.id), q(it.slot), q(it.name), it.price].join(', ') + ')');
const block = '-- BEGIN SHOP ITEMS\n' +
  'insert into public.shop_items (id, slot, name, price) values\n' + rows.join(',\n') + '\n' +
  'on conflict (id) do update set slot = excluded.slot, name = excluded.name, price = excluded.price;\n' +
  'delete from public.shop_items where id not in (' + items.map((it) => q(it.id)).join(', ') + ');\n' +
  '-- END SHOP ITEMS';
const file = path.join(root, 'supabase/02_players_reports.sql');
const sql = fs.readFileSync(file, 'utf8');
const out = sql.replace(/-- BEGIN SHOP ITEMS[\s\S]*-- END SHOP ITEMS/, block);
if (out === sql && !sql.includes(block)) throw new Error('Shop markers not found');
fs.writeFileSync(file, out);
console.log('Wrote ' + items.length + ' shop items');
