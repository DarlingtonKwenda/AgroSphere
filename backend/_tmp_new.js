const pool = require('./db');

(async () => {
  const [rows] = await pool.query(
    `SELECT id, farmer_code, first_name, surname, city, ward, created_at
     FROM farmers ORDER BY id DESC LIMIT 8`
  );
  const [[{ n, newest }]] = await pool.query(
    'SELECT COUNT(*) AS n, MAX(created_at) AS newest FROM farmers'
  );
  const [[{ kadoma }]] = await pool.query("SELECT COUNT(*) AS kadoma FROM farmers WHERE city = 'Kadoma'");
  const [admins] = await pool.query('SELECT id, username, role, working_city FROM admin_users');
  console.log(JSON.stringify({ n, newest, kadoma, admins, rows: rows.slice(0, 2) }, null, 2));
  await pool.end();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
