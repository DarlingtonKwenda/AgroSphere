const COMPANIES = ['Organic Africa', "B'Ayoba", 'KaZa'];

const CERT_ORGANIC = 'Organic';
const CERT_NONE = 'Non-certified';
const CERT_FAIRWILD = 'Organic + Fairwild';

const BAYOBA_ORGANIC_DISTRICTS = 'Rushinga, Mt Darwin, Mudzi';
const BAYOBA_FAIRWILD_DISTRICTS = 'Chimanimani, Buhera, Chipinge';

function both(row) {
  return [CERT_ORGANIC, CERT_NONE].map((certification) => ({ ...row, certification, districts: row.districts || '' }));
}

function bayoba(row) {
  return [
    { ...row, certification: CERT_ORGANIC, districts: row.districts || '' },
    { ...row, certification: CERT_NONE, districts: '' },
    { ...row, certification: CERT_FAIRWILD, districts: BAYOBA_FAIRWILD_DISTRICTS },
  ];
}

const PRODUCT_CATALOG = [
  ...both({ company: 'Organic Africa', line_name: 'Small scale farming', name: 'Rosella', botanical: 'Hibiscus sabdariffa' }),
  ...both({ company: 'Organic Africa', line_name: 'Small scale farming', name: 'Kalahari melon seed', botanical: 'Citrullus lanatus' }),

  ...bayoba({ company: "B'Ayoba", line_name: 'Wild collection', name: 'Baobab whole fruit', botanical: 'Adansonia digitata' }),
  { company: "B'Ayoba", line_name: 'Processing', name: 'Baobab pulp and seed', botanical: '', certification: CERT_ORGANIC, districts: BAYOBA_ORGANIC_DISTRICTS },
  { company: "B'Ayoba", line_name: 'Processing', name: 'Baobab fibre', botanical: '', certification: CERT_ORGANIC, districts: BAYOBA_ORGANIC_DISTRICTS },
  { company: "B'Ayoba", line_name: 'Processing', name: 'Baobab powder', botanical: '', certification: CERT_ORGANIC, districts: BAYOBA_ORGANIC_DISTRICTS },
  { company: "B'Ayoba", line_name: 'Processing', name: 'Baobab seed', botanical: '', certification: CERT_ORGANIC, districts: BAYOBA_ORGANIC_DISTRICTS },
  { company: "B'Ayoba", line_name: 'Processing', name: 'Baobab shells', botanical: '', certification: CERT_ORGANIC, districts: BAYOBA_ORGANIC_DISTRICTS },

  ...both({ company: 'KaZa', line_name: 'Wild harvest', name: 'Ximenia caffra', botanical: 'Ximenia caffra' }),
  ...both({ company: 'KaZa', line_name: 'Wild harvest', name: 'Ximenia americana', botanical: 'Ximenia americana' }),
  ...both({ company: 'KaZa', line_name: 'Wild harvest', name: 'Mongongo', botanical: '' }),
  ...both({ company: 'KaZa', line_name: 'Wild harvest', name: 'Marula', botanical: 'Sclerocarya birrea' }),
  ...both({ company: 'KaZa', line_name: 'Wild harvest', name: 'Resurrection bush leaves', botanical: '' }),
  ...both({ company: 'KaZa', line_name: 'Wild harvest', name: 'Resurrection bush twigs', botanical: '' }),
  ...both({ company: 'KaZa', line_name: 'Wild harvest', name: 'Kigelia', botanical: '' }),
  ...both({ company: 'KaZa', line_name: 'Wild harvest', name: 'Zumbani', botanical: '' }),
  ...both({ company: 'KaZa', line_name: 'Processing', name: 'Baobab oil', botanical: '' }),
  ...both({ company: 'KaZa', line_name: 'Processing', name: 'Mongongo oil', botanical: '' }),
  ...both({ company: 'KaZa', line_name: 'Processing', name: 'Ximenia oil', botanical: '' }),
  ...both({ company: 'KaZa', line_name: 'Processing', name: 'Kalahari melon seed oil', botanical: 'Citrullus lanatus' }),
  ...both({ company: 'KaZa', line_name: 'Processing', name: 'Marula oil', botanical: '' }),
  ...both({ company: 'KaZa', line_name: 'Processing', name: 'Mafura butter', botanical: '' }),
];

async function ensureCompanies(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS clusters (
      id INT AUTO_INCREMENT PRIMARY KEY,
      company VARCHAR(40) NOT NULL,
      name VARCHAR(120) NOT NULL,
      leader_name VARCHAR(160) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY unique_cluster (company, name)
    )
  `);

  const clusterAlters = [
    'ALTER TABLE clusters ADD COLUMN city VARCHAR(100) NULL',
    'ALTER TABLE clusters ADD COLUMN ward VARCHAR(100) NULL',
  ];
  for (const sql of clusterAlters) {
    try {
      await pool.query(sql);
    } catch {
      // Column already exists.
    }
  }
  try {
    await pool.query('ALTER TABLE clusters DROP INDEX unique_cluster');
  } catch {
    // The previous cluster key is already gone.
  }
  try {
    await pool.query('ALTER TABLE clusters ADD UNIQUE KEY unique_cluster (company, city, ward, name)');
  } catch {
    // The ward cluster key already exists.
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS farmer_memberships (
      id INT AUTO_INCREMENT PRIMARY KEY,
      farmer_code VARCHAR(30) NOT NULL,
      company VARCHAR(40) NOT NULL,
      cluster_id INT NULL,
      cluster_name VARCHAR(120) NOT NULL,
      leader_name VARCHAR(160) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY unique_farmer_company (farmer_code, company)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS cluster_contracts (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      cluster_id INT NOT NULL,
      company VARCHAR(40) NOT NULL,
      cluster_name VARCHAR(120) NOT NULL,
      leader_name VARCHAR(160) NOT NULL,
      city VARCHAR(100) NULL,
      ward VARCHAR(100) NULL,
      officer_name VARCHAR(100) NULL,
      signed_at VARCHAR(40) NULL,
      signature_jpeg MEDIUMTEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY unique_cluster_contract (cluster_id)
    )
  `);

  const membershipAlters = [
    'ALTER TABLE farmer_memberships ADD COLUMN city VARCHAR(100) NULL',
    'ALTER TABLE farmer_memberships ADD COLUMN ward VARCHAR(100) NULL',
  ];
  for (const sql of membershipAlters) {
    try {
      await pool.query(sql);
    } catch {
      // Column already exists.
    }
  }

  const companyColumns = [
    'ALTER TABLE purchases ADD COLUMN company VARCHAR(40) NULL',
    'ALTER TABLE purchase_bags ADD COLUMN company VARCHAR(40) NULL',
    'ALTER TABLE processing_steps ADD COLUMN company VARCHAR(40) NULL',
    'ALTER TABLE field_activities ADD COLUMN company VARCHAR(40) NULL',
  ];
  for (const sql of companyColumns) {
    try {
      await pool.query(sql);
    } catch {
      // Column already exists.
    }
  }

  const alters = [
    "ALTER TABLE products ADD COLUMN company VARCHAR(40) NULL",
    "ALTER TABLE products ADD COLUMN line_name VARCHAR(40) NULL",
    "ALTER TABLE products ADD COLUMN botanical VARCHAR(160) NULL",
    "ALTER TABLE products ADD COLUMN certification VARCHAR(40) NULL",
    "ALTER TABLE products ADD COLUMN districts VARCHAR(255) NULL",
  ];
  for (const sql of alters) {
    try {
      await pool.query(sql);
    } catch {
      // Column already exists.
    }
  }
  try {
    await pool.query('ALTER TABLE products DROP INDEX name');
  } catch {
    // The old unique name index is already gone.
  }
  try {
    await pool.query('ALTER TABLE products ADD UNIQUE KEY unique_company_product (company, name, certification)');
  } catch {
    // The company product key already exists.
  }

  const legacy = [
    ['Rosella', 'Organic Africa', 'Small scale farming', 'Hibiscus sabdariffa', CERT_ORGANIC],
    ['Marula', 'KaZa', 'Wild harvest', 'Sclerocarya birrea', CERT_ORGANIC],
  ];
  for (const [name, company, line, botanical, certification] of legacy) {
    await pool.query(
      `UPDATE products
       SET company = ?, line_name = ?, botanical = ?, certification = ?
       WHERE name = ? AND (company IS NULL OR company = '')`,
      [company, line, botanical, certification, name]
    );
  }

  for (const item of PRODUCT_CATALOG) {
    await pool.query(
      `INSERT INTO products (name, price_per_kg, company, line_name, botanical, certification, districts, active)
       VALUES (?, 0, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
         line_name = VALUES(line_name),
         botanical = VALUES(botanical),
         districts = VALUES(districts),
         active = 1`,
      [item.name, item.company, item.line_name, item.botanical || '', item.certification, item.districts || '']
    );
  }

  await pool.query(
    `UPDATE products
     SET active = 0
     WHERE company = ?
       AND line_name = 'Processing'
       AND certification <> ?`,
    ["B'Ayoba", CERT_ORGANIC]
  );
}

module.exports = { COMPANIES, ensureCompanies };
