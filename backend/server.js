const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const pool = require('./db');
const { buildContractPdf, buildClusterContractPdf, signatureBuffer } = require('./contractPdf');
const { initAdminTables, mountAdminAuth, denyUnlessSuper } = require('./adminAuth');
const { COMPANIES, ensureCompanies } = require('./companies');
require('dotenv').config();

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '25mb' }));
mountAdminAuth(app);

const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
app.use('/uploads', express.static(uploadDir));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const safeName = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    cb(null, safeName);
  },
});
const upload = multer({ storage, limits: { fileSize: 150 * 1024 * 1024 } });

function cleanCoord(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function cleanNumber(val) {
  if (val === null || val === undefined || val === '') return 0;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function birthYear(value) {
  const text = String(value);
  const year = Number(text);
  if (text.length === 2) {
    const current = new Date().getFullYear() % 100;
    return year <= current ? 2000 + year : 1900 + year;
  }
  return year;
}

function packBirthDate(year, month, day) {
  year = Number(year);
  month = Number(month);
  day = Number(day);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';
  const today = new Date();
  if (year < 1900 || date.getTime() > today.getTime()) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function normalizeBirthDate(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (/^\d{4}$/.test(raw)) return packBirthDate(Number(raw), 1, 1);
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    const serial = Math.floor(Number(raw));
    if (serial > 3650 && serial < 80000) {
      const date = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
      return packBirthDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
    }
  }
  const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  let match = raw.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})/);
  if (match) return packBirthDate(match[1], match[2], match[3]);
  match = raw.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/);
  if (match) {
    let day = Number(match[1]);
    let month = Number(match[2]);
    if (month > 12 && day <= 12) [day, month] = [month, day];
    return packBirthDate(birthYear(match[3]), month, day);
  }
  match = raw.match(/^(\d{1,2})[\s\-/]+([A-Za-z]{3,})[\s\-/,]+(\d{2,4})$/);
  if (match && months[match[2].slice(0, 3).toLowerCase()]) {
    return packBirthDate(birthYear(match[3]), months[match[2].slice(0, 3).toLowerCase()], match[1]);
  }
  match = raw.match(/^([A-Za-z]{3,})[\s\-/]+(\d{1,2}),?[\s\-/]+(\d{2,4})$/);
  if (match && months[match[1].slice(0, 3).toLowerCase()]) {
    return packBirthDate(birthYear(match[3]), months[match[1].slice(0, 3).toLowerCase()], match[2]);
  }
  return '';
}

function normalizeFarmerType(value) {
  const text = String(value || '').trim().toLowerCase();
  if (text === 'organic') return 'Organic';
  if (text === 'inorganic') return 'Inorganic';
  if (text === 'both') return 'Both';
  return '';
}

function normalizeCertList(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '[]';
  let parts = [];
  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      parts = Array.isArray(parsed) ? parsed : [];
    } catch {
      parts = raw.split(/[,;|\n]/);
    }
  } else {
    parts = raw.split(/[,;|\n]/);
  }
  const names = [...new Set(parts.map((item) => String(item).trim()).filter((name) => {
    const key = name.toLowerCase();
    return name && key !== 'none' && key !== 'n/a' && key !== '-' && key !== 'no';
  }))];
  return JSON.stringify(names);
}

async function rememberCertifications(conn, json) {
  let names = [];
  try {
    const parsed = JSON.parse(json || '[]');
    names = Array.isArray(parsed) ? parsed : [];
  } catch {
    names = [];
  }
  for (const name of names) {
    await conn.query('INSERT IGNORE INTO certification_catalog (name) VALUES (?)', [name]);
  }
}

function recordedBy(row) {
  return String(row?.recorded_by || '').trim().slice(0, 100);
}

function listedName(raw, names) {
  const key = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!key) return '';
  const flat = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/chillies|chilies|chillis/g, 'chilli');
  const exact = names.find((name) => String(name).trim().toLowerCase().replace(/\s+/g, ' ') === key);
  if (exact) return exact;
  const folded = flat(key);
  if (folded.length < 4) return null;
  const loose = names.filter((name) => {
    const other = flat(name);
    return other.length >= 4 && (other.includes(folded) || folded.includes(other));
  });
  return loose.length === 1 ? loose[0] : null;
}

function normalizeProcessStep(value) {
  const text = String(value || '').trim().toLowerCase().replace(/[_-]+/g, ' ');
  if (!text) return '';
  if (text.startsWith('intake') || text.startsWith('receiv')) return 'intake';
  if (text.startsWith('load')) return 'loading';
  if (text.startsWith('off')) return 'offloading';
  if (text.startsWith('crack')) return 'cracking';
  if (text.startsWith('dry')) return 'drying';
  if (text.startsWith('seed clean')) return 'seed_clean';
  if (text.startsWith('clean')) return 'cleaning';
  if (text.startsWith('pulp')) return 'pulp_seed';
  if (text.startsWith('fibre') || text.startsWith('fiber')) return 'fibre';
  if (text.startsWith('powder') || text.startsWith('mill')) return 'powder';
  if (text === 'seed' || text.startsWith('seed sep')) return 'seed';
  if (text.startsWith('shell')) return 'shells';
  if (text.startsWith('press')) return 'pressing';
  if (text.startsWith('oil collect') || text === 'oil collection') return 'oil_collect';
  if (text.startsWith('oil')) return 'oil';
  if (text.startsWith('butter')) return 'butter';
  if (text.startsWith('pack')) return 'packing';
  if (text.startsWith('dispatch') || text.startsWith('export')) return text.startsWith('export') ? 'export' : 'dispatch';
  return text.slice(0, 30);
}

const DISTRICT_CODES = {
  chiredzi: 'CR',
  mwenezi: 'MW',
  chipinge: 'CP',
  beitbridge: 'BB',
  hurungwe: 'HR',
  binga: 'BN',
  nyaminyami: 'NY',
  mbire: 'MB',
  rushinga: 'RS',
  'mt. darwin': 'MD',
  'mt darwin': 'MD',
  murewa: 'MR',
  mudzi: 'MU',
  gwanda: 'GW',
  mutoko: 'MT',
  zvimba: 'ZV',
  kadoma: 'KD',
  marondera: 'MA',
};

function getDistrict2Code(district = '') {
  const key = String(district).trim().toLowerCase();
  if (DISTRICT_CODES[key]) return DISTRICT_CODES[key];
  const letters = key.replace(/[^a-z]/g, '').toUpperCase();
  return (letters.slice(0, 2) || 'AG').padEnd(2, 'X');
}

function getWardNumberStr(ward = '') {
  const m = String(ward).match(/(\d+)/);
  return m ? m[1] : '1';
}

async function initDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS farmers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      farmer_code VARCHAR(30) NOT NULL UNIQUE,
      first_name VARCHAR(100) NOT NULL,
      surname VARCHAR(100) NULL,
      gender VARCHAR(20) DEFAULT 'Male',
      marital_status VARCHAR(30) DEFAULT 'Single',
      date_of_birth VARCHAR(40) NULL,
      national_id VARCHAR(50) NULL,
      cell_number VARCHAR(40) NULL,
      hectares DECIMAL(10, 2) DEFAULT 0,
      remarks VARCHAR(255) NULL,
      ward VARCHAR(100) NULL,
      city VARCHAR(100) NULL,
      province VARCHAR(100) NULL,
      has_bank_details TINYINT(1) DEFAULT 0,
      bank_name VARCHAR(100) NULL,
      account_number VARCHAR(50) NULL,
      farmer_type VARCHAR(20) NULL,
      certifications TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS farm_mappings (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      farmer_code VARCHAR(30) NOT NULL,
      city VARCHAR(100) NULL,
      coordinates LONGTEXT NULL,
      point_count INT DEFAULT 0,
      area_hectares DECIMAL(10, 2) DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS purchases (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      farmer_code VARCHAR(30) NOT NULL,
      city VARCHAR(100) NULL,
      lot_code VARCHAR(40) NULL,
      produce_name VARCHAR(100) NOT NULL,
      weight_kg DECIMAL(10, 2) NOT NULL,
      price_per_kg DECIMAL(10, 2) NOT NULL,
      total_payment DECIMAL(12, 2) NOT NULL,
      purchased_at VARCHAR(40) NULL,
      buying_time INT NULL,
      recorded_by VARCHAR(100) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS trainings (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      farmer_code VARCHAR(30) NOT NULL,
      city VARCHAR(100) NULL,
      topic VARCHAR(150) NOT NULL,
      trainer_name VARCHAR(120) NULL,
      training_date VARCHAR(40) NULL,
      notes TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS processing_batches (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      batch_code VARCHAR(40) NOT NULL,
      bag_code VARCHAR(40) NULL,
      farmer_code VARCHAR(30) NULL,
      city VARCHAR(100) NULL,
      processing_center VARCHAR(120) NULL,
      processed_product VARCHAR(120) NULL,
      intake_weighing TINYINT(1) DEFAULT 0,
      quality_grading TINYINT(1) DEFAULT 0,
      milling_drying TINYINT(1) DEFAULT 0,
      packaging TINYINT(1) DEFAULT 0,
      package_weight_kg DECIMAL(10, 2) DEFAULT 0,
      package_unit VARCHAR(30) DEFAULT 'kg',
      dispatch_gmb TINYINT(1) DEFAULT 0,
      bag_status VARCHAR(40) DEFAULT 'OK',
      issue_note TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);

  const alters = [
    'ALTER TABLE farmers ADD COLUMN province VARCHAR(100) NULL',
    'ALTER TABLE farmers ADD COLUMN gender VARCHAR(20) DEFAULT "Male"',
    'ALTER TABLE farmers ADD COLUMN marital_status VARCHAR(30) DEFAULT "Single"',
    'ALTER TABLE farmers ADD COLUMN cell_number VARCHAR(40) NULL',
    'ALTER TABLE farmers ADD COLUMN hectares DECIMAL(10, 2) DEFAULT 0',
    'ALTER TABLE farmers ADD COLUMN remarks VARCHAR(255) NULL',
    'ALTER TABLE farmers ADD COLUMN bank_name VARCHAR(100) NULL',
    'ALTER TABLE farmers ADD COLUMN account_number VARCHAR(50) NULL',
    'ALTER TABLE farm_mappings ADD COLUMN city VARCHAR(100) NULL',
    'ALTER TABLE farm_mappings ADD COLUMN area_hectares DECIMAL(10, 2) DEFAULT 0',
    'ALTER TABLE purchases ADD COLUMN city VARCHAR(100) NULL',
    'ALTER TABLE purchases ADD COLUMN lot_code VARCHAR(40) NULL',
    'ALTER TABLE purchases ADD COLUMN buying_time INT NULL',
    'ALTER TABLE trainings ADD COLUMN city VARCHAR(100) NULL',
    'ALTER TABLE trainings ADD COLUMN farmer_name VARCHAR(160) NULL',
    'ALTER TABLE processing_batches ADD COLUMN city VARCHAR(100) NULL',
    'ALTER TABLE processing_batches ADD COLUMN processing_center VARCHAR(120) NULL',
    'ALTER TABLE processing_batches ADD COLUMN processed_product VARCHAR(120) NULL',
    'ALTER TABLE processing_batches ADD COLUMN package_unit VARCHAR(30) DEFAULT "kg"',
    'ALTER TABLE processing_batches ADD COLUMN bag_code VARCHAR(40) NULL',
    'ALTER TABLE processing_batches ADD COLUMN bag_status VARCHAR(40) DEFAULT "OK"',
    'ALTER TABLE processing_batches ADD COLUMN issue_note TEXT NULL',
    'ALTER TABLE farmer_contracts ADD COLUMN photo_jpeg MEDIUMTEXT NULL',
    'ALTER TABLE farmers ADD COLUMN farmer_type VARCHAR(20) NULL',
    'ALTER TABLE farmers ADD COLUMN certifications TEXT NULL',
    'ALTER TABLE processing_batches ADD COLUMN raw_crop VARCHAR(80) NULL',
    'ALTER TABLE processing_batches ADD COLUMN raw_weight_kg DECIMAL(10, 2) DEFAULT 0',
    'ALTER TABLE processing_batches ADD COLUMN steps_done TEXT NULL',
    'ALTER TABLE processing_batches ADD COLUMN recorded_by VARCHAR(100) NULL',
    'ALTER TABLE processing_batches ADD COLUMN worked_on VARCHAR(40) NULL',
  ];

  for (const sql of alters) {
    try {
      await pool.query(sql);
    } catch {
      // Ignore if column already exists
    }
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS input_catalog (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(120) NOT NULL UNIQUE,
      unit VARCHAR(40) DEFAULT 'kg',
      unit_cost DECIMAL(10, 2) DEFAULT 0
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS input_supplies (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      farmer_code VARCHAR(30) NOT NULL,
      city VARCHAR(100) NULL,
      input_name VARCHAR(120) NOT NULL,
      quantity DECIMAL(10, 2) NOT NULL,
      unit VARCHAR(40) DEFAULT 'kg',
      unit_cost DECIMAL(10, 2) DEFAULT 0,
      total_value DECIMAL(12, 2) DEFAULT 0,
      supply_type VARCHAR(30) DEFAULT 'Grant',
      supplied_at VARCHAR(40) NULL,
      notes TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_supply_farmer (farmer_code)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_releases (
      id INT AUTO_INCREMENT PRIMARY KEY,
      version VARCHAR(30) NOT NULL,
      release_notes TEXT,
      file_name VARCHAR(255) NOT NULL,
      file_url VARCHAR(255) NOT NULL,
      file_size_mb DECIMAL(10, 2) DEFAULT 0,
      uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS processing_steps (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      step VARCHAR(30) NOT NULL,
      city VARCHAR(100) NULL,
      crop VARCHAR(100) NULL,
      ref_code VARCHAR(40) NULL,
      loading_uuid VARCHAR(64) NULL,
      qty_in DECIMAL(12, 2) DEFAULT 0,
      unit_in VARCHAR(20) DEFAULT 'kg',
      qty_out DECIMAL(12, 2) DEFAULT 0,
      unit_out VARCHAR(20) DEFAULT 'kg',
      vehicle_plate VARCHAR(30) NULL,
      place_from VARCHAR(120) NULL,
      place_to VARCHAR(120) NULL,
      worked_on VARCHAR(40) NULL,
      notes TEXT NULL,
      recorded_by VARCHAR(100) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_step_city (city),
      INDEX idx_step_kind (step)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS processing_centers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(120) NOT NULL UNIQUE,
      city VARCHAR(100) NOT NULL
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS purchase_bags (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      bag_code VARCHAR(40) NOT NULL UNIQUE,
      purchase_uuid VARCHAR(64) NOT NULL,
      farmer_code VARCHAR(30) NOT NULL,
      city VARCHAR(100) NULL,
      produce_name VARCHAR(100) NOT NULL,
      bag_number INT NOT NULL,
      weight_kg DECIMAL(10, 2) NOT NULL,
      price_per_kg DECIMAL(10, 2) NOT NULL,
      bag_status VARCHAR(40) DEFAULT 'Bought',
      issue_note TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_bag_code (bag_code),
      INDEX idx_bag_farmer (farmer_code)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS locations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      province VARCHAR(100) NOT NULL,
      city VARCHAR(100) NOT NULL,
      ward VARCHAR(100) NOT NULL,
      UNIQUE KEY unique_loc (province, city, ward)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS ward_hubs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      city VARCHAR(100) NOT NULL,
      name VARCHAR(120) NOT NULL,
      UNIQUE KEY unique_ward_hub (city, name)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS products (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL UNIQUE,
      price_per_kg DECIMAL(10, 2) NOT NULL,
      active BOOLEAN DEFAULT TRUE
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS processed_products (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(120) NOT NULL UNIQUE,
      source_crop VARCHAR(100) NOT NULL,
      unit VARCHAR(30) DEFAULT 'Litres'
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS certification_catalog (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(160) NOT NULL UNIQUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS survey_catalog (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(160) NOT NULL UNIQUE,
      questions LONGTEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS surveys (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      farmer_code VARCHAR(30) NOT NULL,
      city VARCHAR(100) NULL,
      survey_title VARCHAR(160) NULL,
      growth_stage VARCHAR(120) NULL,
      pest_pressure VARCHAR(40) NULL,
      answers LONGTEXT NULL,
      general_notes TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_survey_city (city),
      INDEX idx_survey_farmer (farmer_code)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS training_catalog (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(150) NOT NULL UNIQUE,
      description TEXT,
      material_content LONGTEXT NULL,
      material_file_name VARCHAR(255) NULL,
      material_file_url VARCHAR(255) NULL,
      material_file_type VARCHAR(100) NULL
    )
  `);

  const trainingAlters = [
    'ALTER TABLE training_catalog ADD COLUMN material_content LONGTEXT NULL',
    'ALTER TABLE training_catalog ADD COLUMN material_file_name VARCHAR(255) NULL',
    'ALTER TABLE training_catalog ADD COLUMN material_file_url VARCHAR(255) NULL',
    'ALTER TABLE training_catalog ADD COLUMN material_file_type VARCHAR(100) NULL',
  ];
  for (const sql of trainingAlters) {
    try {
      await pool.query(sql);
    } catch {
      // Ignore if exists
    }
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS buyer_floats (
      id INT AUTO_INCREMENT PRIMARY KEY,
      city VARCHAR(100) NOT NULL,
      amount_issued DECIMAL(12,2) NOT NULL,
      issued_at DATETIME NOT NULL,
      notes VARCHAR(255) NULL,
      amount_returned DECIMAL(12,2) NULL,
      returned_at DATETIME NULL,
      return_notes VARCHAR(255) NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'open',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_float_city (city, status)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS field_activities (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      farmer_code VARCHAR(30) NOT NULL,
      city VARCHAR(100) NULL,
      activity_name VARCHAR(100) NOT NULL,
      crop_name VARCHAR(100) NULL,
      activity_date VARCHAR(40) NULL,
      notes TEXT NULL,
      officer_name VARCHAR(100) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_activity_farmer (farmer_code),
      INDEX idx_activity_city (city)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS farmer_contracts (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      farmer_code VARCHAR(30) NOT NULL,
      farmer_name VARCHAR(160) NULL,
      national_id VARCHAR(50) NULL,
      cell_number VARCHAR(40) NULL,
      province VARCHAR(100) NULL,
      city VARCHAR(100) NULL,
      ward VARCHAR(100) NULL,
      officer_name VARCHAR(100) NULL,
      signed_at VARCHAR(40) NULL,
      signature_jpeg MEDIUMTEXT NULL,
      photo_jpeg MEDIUMTEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_contract_city (city),
      INDEX idx_contract_farmer (farmer_code)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS field_agents (
      id INT AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(60) NOT NULL UNIQUE,
      password VARCHAR(60) NOT NULL,
      full_name VARCHAR(100) NOT NULL,
      province VARCHAR(100) NOT NULL,
      city VARCHAR(100) NOT NULL
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS agg_loadings (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      city VARCHAR(100) NULL,
      produce_name VARCHAR(100) NOT NULL,
      from_level VARCHAR(30) NOT NULL,
      from_ward VARCHAR(100) NULL,
      to_level VARCHAR(30) NOT NULL,
      to_ward VARCHAR(100) NULL,
      vehicle_plate VARCHAR(30) NOT NULL,
      destination_hub VARCHAR(120) NULL,
      load_lat DECIMAL(10, 6) NULL,
      load_lng DECIMAL(10, 6) NULL,
      kg_loaded DECIMAL(12, 2) NOT NULL,
      loaded_at VARCHAR(40) NULL,
      notes TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_load_city (city)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS agg_offloads (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      loading_uuid VARCHAR(64) NOT NULL,
      city VARCHAR(100) NULL,
      produce_name VARCHAR(100) NULL,
      offload_level VARCHAR(30) NULL,
      offload_ward VARCHAR(100) NULL,
      vehicle_plate VARCHAR(30) NULL,
      destination_hub VARCHAR(120) NULL,
      dest_lat DECIMAL(10, 6) NULL,
      dest_lng DECIMAL(10, 6) NULL,
      kg_loaded DECIMAL(12, 2) DEFAULT 0,
      kg_offloaded DECIMAL(12, 2) NOT NULL,
      offloaded_at VARCHAR(40) NULL,
      notes TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_off_loading (loading_uuid),
      INDEX idx_off_city (city)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS agg_cleanings (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      city VARCHAR(100) NULL,
      produce_name VARCHAR(100) NOT NULL,
      hub_name VARCHAR(150) NULL,
      kg_input DECIMAL(12, 2) NOT NULL,
      kg_stones DECIMAL(12, 2) DEFAULT 0,
      kg_chaff DECIMAL(12, 2) DEFAULT 0,
      kg_clean DECIMAL(12, 2) DEFAULT 0,
      cleaned_at VARCHAR(40) NULL,
      notes TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_clean_city (city)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS agg_extractions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      city VARCHAR(100) NULL,
      produce_name VARCHAR(100) NOT NULL,
      hub_name VARCHAR(150) NULL,
      kg_input DECIMAL(12, 2) NOT NULL,
      oil_litres DECIMAL(12, 2) DEFAULT 0,
      seed_kg DECIMAL(12, 2) DEFAULT 0,
      processed_at VARCHAR(40) NULL,
      notes TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_ext_city (city)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS agg_dispatches (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_uuid VARCHAR(64) NOT NULL UNIQUE,
      city VARCHAR(100) NULL,
      produce_name VARCHAR(100) NULL,
      item VARCHAR(20) NOT NULL,
      channel VARCHAR(20) NOT NULL,
      quantity DECIMAL(12, 2) NOT NULL,
      unit VARCHAR(20) NULL,
      destination VARCHAR(255) NULL,
      hub_name VARCHAR(120) NULL,
      vehicle_plate VARCHAR(30) NULL,
      dispatched_at VARCHAR(40) NULL,
      notes TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_disp_city (city)
    )
  `);

  const aggAlters = [
    'ALTER TABLE agg_loadings ADD COLUMN destination_hub VARCHAR(120) NULL',
    'ALTER TABLE agg_loadings ADD COLUMN load_lat DECIMAL(10, 6) NULL',
    'ALTER TABLE agg_loadings ADD COLUMN load_lng DECIMAL(10, 6) NULL',
    'ALTER TABLE agg_offloads ADD COLUMN destination_hub VARCHAR(120) NULL',
    'ALTER TABLE agg_offloads ADD COLUMN dest_lat DECIMAL(10, 6) NULL',
    'ALTER TABLE agg_offloads ADD COLUMN dest_lng DECIMAL(10, 6) NULL',
    'ALTER TABLE agg_dispatches ADD COLUMN hub_name VARCHAR(120) NULL',
    'ALTER TABLE purchases ADD COLUMN recorded_by VARCHAR(100) NULL',
    'ALTER TABLE purchase_bags ADD COLUMN recorded_by VARCHAR(100) NULL',
    'ALTER TABLE agg_loadings ADD COLUMN recorded_by VARCHAR(100) NULL',
    'ALTER TABLE agg_offloads ADD COLUMN recorded_by VARCHAR(100) NULL',
    'ALTER TABLE agg_cleanings ADD COLUMN recorded_by VARCHAR(100) NULL',
    'ALTER TABLE agg_extractions ADD COLUMN recorded_by VARCHAR(100) NULL',
    'ALTER TABLE agg_dispatches ADD COLUMN recorded_by VARCHAR(100) NULL',
    'ALTER TABLE agg_dispatches MODIFY destination VARCHAR(255) NULL',
    'ALTER TABLE buyer_floats ADD COLUMN issued_to VARCHAR(100) NULL',
    'ALTER TABLE agg_extractions ADD COLUMN output_item VARCHAR(20) NULL',
    'ALTER TABLE agg_extractions ADD COLUMN bale_count DECIMAL(12, 2) NULL',
    'ALTER TABLE agg_extractions ADD COLUMN cake_kg DECIMAL(12, 2) NULL',
    'ALTER TABLE agg_extractions ADD COLUMN slug_kg DECIMAL(12, 2) NULL',
    'ALTER TABLE agg_extractions ADD COLUMN farm_seed_kg DECIMAL(12, 2) NULL',
    'ALTER TABLE agg_extractions ADD COLUMN sort_black_kg DECIMAL(12, 2) NULL',
    'ALTER TABLE agg_extractions ADD COLUMN sort_white_kg DECIMAL(12, 2) NULL',
    "ALTER TABLE agg_dispatches MODIFY item VARCHAR(20) NOT NULL",
  ];
  for (const sql of aggAlters) {
    try {
      await pool.query(sql);
    } catch {
      // Ignore if the column already exists
    }
  }

  const [[{ locCount }]] = await pool.query('SELECT COUNT(*) AS locCount FROM locations');
  if (locCount === 0) {
    await pool.query(`
      INSERT IGNORE INTO locations (province, city, ward) VALUES
      ('Mashonaland East', 'Murewa', 'Ward 1 - Murewa Centre'),
      ('Mashonaland East', 'Murewa', 'Ward 4 - Nyadire'),
      ('Mashonaland West', 'Kadoma', 'Ward 2 - Rimuka'),
      ('Mashonaland West', 'Kadoma', 'Ward 5 - Eiffel Flats')
    `);
  }

  const [hubCities] = await pool.query('SELECT DISTINCT city FROM locations WHERE city IS NOT NULL AND city <> ""');
  for (const row of hubCities) {
    await pool.query(
      'INSERT IGNORE INTO ward_hubs (city, name) VALUES (?, ?)',
      [row.city, `${row.city} Ward Hub`]
    );
  }

  await pool.query("UPDATE input_catalog SET unit = 'kg' WHERE LOWER(REPLACE(unit, ' ', '')) LIKE '%bag%'");

  const [[{ inputCount }]] = await pool.query('SELECT COUNT(*) AS inputCount FROM input_catalog');
  if (inputCount === 0) {
    await pool.query(`
      INSERT IGNORE INTO input_catalog (name, unit, unit_cost) VALUES
      ('Rosella Seed', 'kg', 12.00),
      ('Chilli Seedlings', 'Seedlings', 0.02),
      ('Organic Compost', 'kg', 15.00),
      ('Bio-Pesticide', 'Litres', 8.50)
    `);
  }

  const [[{ centerCount }]] = await pool.query('SELECT COUNT(*) AS centerCount FROM processing_centers');
  if (centerCount === 0) {
    await pool.query(`
      INSERT IGNORE INTO processing_centers (name, city) VALUES
      ('Kadoma Central Processing Center', 'Kadoma'),
      ('Murewa Processing Depot', 'Murewa')
    `);
  }

  await pool.query(`
    INSERT IGNORE INTO products (name, price_per_kg)
    SELECT 'Sugar Beans', 0
    FROM DUAL
    WHERE NOT EXISTS (
      SELECT 1 FROM products
      WHERE LOWER(REPLACE(name, ' ', '')) LIKE '%sugarbean%'
    )
  `);

  const [[{ prodCount }]] = await pool.query('SELECT COUNT(*) AS prodCount FROM products');
  if (prodCount === 0) {
    await pool.query(`
      INSERT IGNORE INTO products (name, price_per_kg) VALUES
      ('Rosella', 2.50),
      ('Marula', 1.80),
      ('Birds Eye Chillies', 2.00)
    `);
  }

  const [[{ procProdCount }]] = await pool.query('SELECT COUNT(*) AS procProdCount FROM processed_products');
  if (procProdCount === 0) {
    await pool.query(`
      INSERT IGNORE INTO processed_products (name, source_crop, unit) VALUES
      ('Rosella Oil', 'Rosella', 'Litres'),
      ('Dried Rosella Tea', 'Rosella', 'kg'),
      ('Marula Oil', 'Marula', 'Litres'),
      ('Baobab Powder', 'Baobab', 'kg')
    `);
  }

  const [[{ agentCount }]] = await pool.query('SELECT COUNT(*) AS agentCount FROM field_agents');
  if (agentCount === 0) {
    await pool.query(`
      INSERT IGNORE INTO field_agents (username, password, full_name, province, city) VALUES
      ('murewa', '1234', 'Murewa Phone', 'Mashonaland East', 'Murewa'),
      ('kadoma', '1234', 'Kadoma Phone', 'Mashonaland West', 'Kadoma')
    `);
  }

  await initAdminTables();
  await ensureCompanies(pool);
}

async function fetchAggregation(city) {
  const hub = canonicalFinalHub(city);
  if (hub) {
    const [loadings] = await pool.query(
      `SELECT * FROM agg_loadings
       WHERE (to_level = 'final_hub' OR from_level = 'ward_hub') AND LOWER(destination_hub) = LOWER(?)
       ORDER BY created_at DESC`,
      [hub]
    );
    const ids = loadings.map((row) => row.client_uuid).filter(Boolean);
    const [offloads] = ids.length
      ? await pool.query(
        `SELECT * FROM agg_offloads WHERE loading_uuid IN (${ids.map(() => '?').join(',')}) OR LOWER(destination_hub) = LOWER(?) ORDER BY created_at DESC`,
        [...ids, hub]
      )
      : await pool.query('SELECT * FROM agg_offloads WHERE LOWER(destination_hub) = LOWER(?) ORDER BY created_at DESC', [hub]);
    const hubWhere = 'WHERE LOWER(hub_name) = LOWER(?) OR LOWER(city) = LOWER(?) ORDER BY created_at DESC';
    const [cleanings] = await pool.query(`SELECT * FROM agg_cleanings ${hubWhere}`, [hub, hub]);
    const [extractions] = await pool.query(`SELECT * FROM agg_extractions ${hubWhere}`, [hub, hub]);
    const [dispatches] = await pool.query(`SELECT * FROM agg_dispatches ${hubWhere}`, [hub, hub]);
    return { loadings, offloads, cleanings, extractions, dispatches };
  }
  const where = city ? 'WHERE city = ?' : '';
  const params = city ? [city] : [];
  const [loadings] = await pool.query(`SELECT * FROM agg_loadings ${where} ORDER BY created_at DESC`, params);
  const [offloads] = await pool.query(`SELECT * FROM agg_offloads ${where} ORDER BY created_at DESC`, params);
  const [cleanings] = await pool.query(`SELECT * FROM agg_cleanings ${where} ORDER BY created_at DESC`, params);
  const [extractions] = await pool.query(`SELECT * FROM agg_extractions ${where} ORDER BY created_at DESC`, params);
  const [dispatches] = await pool.query(`SELECT * FROM agg_dispatches ${where} ORDER BY created_at DESC`, params);
  return { loadings, offloads, cleanings, extractions, dispatches };
}

async function fetchStockPurchases(city) {
  const [rows] = await pool.query(
    `SELECT p.client_uuid, p.farmer_code, p.city, p.company, p.produce_name, p.weight_kg, p.price_per_kg, p.total_payment, p.purchased_at, p.created_at, p.recorded_by, f.ward,
            TRIM(CONCAT(COALESCE(f.first_name, ''), ' ', COALESCE(f.surname, ''))) AS farmer_name
     FROM purchases p
     LEFT JOIN farmers f ON p.farmer_code = f.farmer_code
     WHERE p.city = ?`,
    [city || '']
  );
  return rows;
}

async function fetchFloats(city) {
  const hasCity = city && city !== 'ALL';
  const [rows] = await pool.query(
    `SELECT * FROM buyer_floats ${hasCity ? 'WHERE city = ?' : ''} ORDER BY issued_at DESC`,
    hasCity ? [city] : []
  );
  return rows;
}

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', message: 'Backend & MySQL connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', error: err.message });
  }
});

// ================= APP RELEASES & LATEST APK DOWNLOAD =================
app.get('/api/web-build', (req, res) => {
  const file = path.join(__dirname, '../mobile-app/dist/build.json');
  res.set('Cache-Control', 'no-store');
  if (!fs.existsSync(file)) return res.json({ id: null });
  try {
    res.json(JSON.parse(fs.readFileSync(file, 'utf8')));
  } catch {
    res.json({ id: null });
  }
});

app.get('/api/app-version', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM app_releases ORDER BY id DESC');
    res.json({ latest: rows[0] || null, history: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/app-releases', upload.single('apk'), async (req, res) => {
  const { version, release_notes } = req.body;
  if (!req.file || !version) {
    return res.status(400).json({ error: 'Version number and APK file are required.' });
  }
  const sizeMb = (req.file.size / (1024 * 1024)).toFixed(2);
  try {
    await pool.query(
      `INSERT INTO app_releases (version, release_notes, file_name, file_url, file_size_mb)
       VALUES (?, ?, ?, ?, ?)`,
      [version.trim(), release_notes || '', req.file.originalname, `/uploads/${req.file.filename}`, sizeMb]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/app-releases/:id', async (req, res) => {
  await pool.query('DELETE FROM app_releases WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.get('/download/latest.apk', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM app_releases ORDER BY id DESC LIMIT 1');
    if (rows.length === 0) return res.redirect('/app/');
    const latest = rows[0];
    const filePath = path.join(__dirname, latest.file_url);
    if (!fs.existsSync(filePath)) return res.redirect('/app/');
    res.download(filePath, `Organic-Africa-v${latest.version}.apk`);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

const FINAL_HUBS = ['Mbire AH', 'Save AH', 'Rutenga AH', 'Rushinga AH', 'Hurungwe AH'];
const HUB_BUYING_DISTRICT = {
  'Rutenga AH': 'Chiredzi',
  'Rushinga AH': 'Rushinga',
  'Hurungwe AH': 'Hurungwe',
};

function canonicalFinalHub(name) {
  const key = String(name || '').trim().toLowerCase();
  return FINAL_HUBS.find((hub) => hub.toLowerCase() === key) || '';
}

function hubBuyingDistrict(name) {
  const key = String(name || '').trim().toLowerCase();
  const found = Object.entries(HUB_BUYING_DISTRICT).find(([hub]) => hub.toLowerCase() === key);
  return found ? found[1] : '';
}

const DISTRICT_ALIASES = [
  ['murewa', 'murehwa'],
  ['ump', 'uzumba-maramba-pfungwe'],
];

function districtKeys(name) {
  const key = String(name || '').trim().toLowerCase();
  if (!key) return [];
  const group = DISTRICT_ALIASES.find((names) => names.includes(key));
  return group ? group : [key];
}

function districtInClause(column, name) {
  const keys = districtKeys(name);
  if (!keys.length) return { sql: '1 = 0', params: [] };
  return {
    sql: `LOWER(TRIM(${column})) IN (${keys.map(() => '?').join(',')})`,
    params: keys,
  };
}

async function clusterContractsForDistrict(city) {
  const place = hubBuyingDistrict(city) || city || '';
  const match = districtInClause('city', place);
  const [rows] = await pool.query(
    `SELECT client_uuid, cluster_id, company, cluster_name, leader_name, city, ward, officer_name, signed_at, signature_jpeg
     FROM cluster_contracts WHERE ${match.sql}`,
    match.params
  );
  return rows;
}

async function farmersForDistrict(city) {
  const place = hubBuyingDistrict(city) || city || '';
  const match = districtInClause('city', place);
  const [farmers] = await pool.query(
    `SELECT * FROM farmers WHERE ${match.sql} ORDER BY created_at DESC`,
    match.params
  );
  return withMemberships(farmers);
}

async function withMemberships(rows) {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) return list;
  const codes = [...new Set(list.map((row) => row.farmer_code).filter(Boolean))];
  if (!codes.length) return list.map((row) => ({ ...row, memberships: [] }));
  const [memberships] = await pool.query(
    'SELECT farmer_code, company, cluster_id, cluster_name, leader_name, city, ward FROM farmer_memberships WHERE farmer_code IN (?)',
    [codes]
  );
  const byCode = new Map();
  for (const row of memberships) {
    const current = byCode.get(row.farmer_code) || [];
    current.push({
      company: row.company,
      cluster_id: row.cluster_id,
      cluster_name: row.cluster_name,
      leader_name: row.leader_name,
      city: row.city || '',
      ward: row.ward || '',
    });
    byCode.set(row.farmer_code, current);
  }
  return list.map((row) => ({ ...row, memberships: byCode.get(row.farmer_code) || [] }));
}

async function saveMemberships(conn, farmerCode, memberships) {
  const list = Array.isArray(memberships) ? memberships : [];
  for (const item of list) {
    const company = String(item?.company || '').trim();
    const clusterName = String(item?.cluster_name || '').trim();
    const leaderName = String(item?.leader_name || '').trim();
    const city = String(item?.city || '').trim();
    const ward = String(item?.ward || '').trim();
    if (!COMPANIES.includes(company) || !clusterName || !leaderName) continue;
    await conn.query(
      `INSERT INTO farmer_memberships (farmer_code, company, cluster_id, cluster_name, leader_name, city, ward)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         cluster_id = VALUES(cluster_id),
         cluster_name = VALUES(cluster_name),
         leader_name = VALUES(leader_name),
         city = VALUES(city),
         ward = VALUES(ward)`,
      [farmerCode, company, Number(item.cluster_id) || null, clusterName, leaderName, city, ward]
    );
  }
}

async function placesForDistrict(city) {
  const place = hubBuyingDistrict(city) || city || '';
  const match = districtInClause('city', place);
  const [wards] = await pool.query(
    `SELECT * FROM locations WHERE ${match.sql} ORDER BY ward ASC`,
    match.params
  );
  const [wardHubs] = await pool.query(
    `SELECT * FROM ward_hubs WHERE ${match.sql} ORDER BY name ASC`,
    match.params
  );
  return { wards, wardHubs };
}

async function loadTrainingPrograms() {
  const [catalog] = await pool.query(
    'SELECT id, title, material_content, material_file_name, material_file_url, material_file_type FROM training_catalog ORDER BY title ASC'
  );
  const [recorded] = await pool.query(
    "SELECT DISTINCT topic FROM trainings WHERE topic IS NOT NULL AND TRIM(topic) <> '' ORDER BY topic ASC"
  );
  const seen = new Set(catalog.map((row) => String(row.title || '').trim().toLowerCase()));
  const extras = [];
  for (const row of recorded) {
    const title = String(row.topic || '').trim();
    const key = title.toLowerCase();
    if (!title || seen.has(key)) continue;
    seen.add(key);
    extras.push({
      id: `topic:${key}`,
      title,
      material_content: null,
      material_file_name: null,
      material_file_url: null,
      material_file_type: null,
    });
  }
  return [...catalog, ...extras].sort((a, b) => String(a.title).localeCompare(String(b.title)));
}

app.get('/api/districts', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT DISTINCT province, city FROM locations WHERE city IS NOT NULL AND city <> "" ORDER BY city'
    );
    res.json(rows.map((row) => ({ ...row, kind: 'district' })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ================= MOBILE LOGIN & CONFIG =================
async function loadFieldDirectory() {
  const [agents] = await pool.query('SELECT id, username, full_name, password, province, city FROM field_agents ORDER BY full_name');
  const [locations] = await pool.query('SELECT * FROM locations ORDER BY province, city, ward');
  const [wardHubs] = await pool.query('SELECT * FROM ward_hubs ORDER BY city, name');
  const [products] = await pool.query('SELECT * FROM products WHERE active = 1 ORDER BY name ASC');
  const [processedProducts] = await pool.query('SELECT * FROM processed_products ORDER BY name ASC');
  const [processingCenters] = await pool.query('SELECT * FROM processing_centers ORDER BY name ASC');
  const [inputCatalog] = await pool.query('SELECT * FROM input_catalog ORDER BY name ASC');
  const trainings = await loadTrainingPrograms();
  const [surveyTemplates] = await pool.query('SELECT * FROM survey_catalog ORDER BY title ASC');
  const [certifications] = await pool.query('SELECT * FROM certification_catalog ORDER BY name ASC');
  const [clusters] = await pool.query('SELECT * FROM clusters ORDER BY company, city, ward, name');
  const [districtRows] = await pool.query(
    'SELECT DISTINCT province, city FROM locations WHERE city IS NOT NULL AND city <> "" ORDER BY city'
  );
  const places = districtRows.map((row) => ({ ...row, kind: 'district' }));
  return { agents, places, locations, wardHubs, products, processedProducts, processingCenters, inputCatalog, trainings, surveyTemplates, certifications, clusters };
}

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const signIn = String(username || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const [agents] = await pool.query(
      'SELECT id, username, full_name, province, city FROM field_agents WHERE username = ? AND password = ?',
      [signIn, password]
    );
    if (agents.length === 0) {
      return res.status(401).json({ success: false, message: 'That name and PIN do not match a field login.' });
    }
    const storedCity = String(agents[0].city || '').trim();
    if (!storedCity) {
      return res.status(400).json({ success: false, message: 'This login has no district yet. Ask the office to set the district for this name.' });
    }
    const hubName = canonicalFinalHub(storedCity);
    const [places] = hubName
      ? [[]]
      : await pool.query(
        'SELECT province, city FROM locations WHERE LOWER(city) = LOWER(?) LIMIT 1',
        [storedCity]
      );
    const agent = {
      ...agents[0],
      city: hubName || places[0]?.city || storedCity,
      province: hubName ? 'Final hub' : (places[0]?.province || agents[0].province || ''),
    };

    const { wards, wardHubs } = await placesForDistrict(agent.city);
    const [products] = await pool.query('SELECT * FROM products WHERE active = 1 ORDER BY name ASC');
    const [processedProducts] = await pool.query('SELECT * FROM processed_products ORDER BY name ASC');
    const [processingCenters] = await pool.query('SELECT * FROM processing_centers ORDER BY name ASC');
    const [inputCatalog] = await pool.query('SELECT * FROM input_catalog ORDER BY name ASC');
    const trainings = await loadTrainingPrograms();
    const [surveyTemplates] = await pool.query('SELECT * FROM survey_catalog ORDER BY title ASC');
    const [certifications] = await pool.query('SELECT * FROM certification_catalog ORDER BY name ASC');
    const [clusters] = await pool.query('SELECT * FROM clusters ORDER BY company, city, ward, name');
    const farmers = await farmersForDistrict(agent.city);
    const clusterContracts = await clusterContractsForDistrict(agent.city);
    const [bags] = await pool.query('SELECT * FROM purchase_bags WHERE city = ? ORDER BY created_at DESC LIMIT 200', [agent.city]);
    const [purchases] = await pool.query(
      `SELECT p.*, TRIM(CONCAT(COALESCE(f.first_name, ''), ' ', COALESCE(f.surname, ''))) AS farmer_name
       FROM purchases p
       LEFT JOIN farmers f ON p.farmer_code = f.farmer_code
       WHERE p.city = ? AND p.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
       ORDER BY p.created_at DESC LIMIT 200`,
      [agent.city]
    );
    const aggregation = await fetchAggregation(agent.city);
    const stockPurchases = await fetchStockPurchases(agent.city);

    res.json({
      success: true,
      agent,
      directory: await loadFieldDirectory(),
      config: {
        wards, wardHubs, products, processedProducts, processingCenters, inputCatalog, trainings, surveyTemplates, certifications, clusters, clusterContracts, farmers, bags, purchases,
        stockPurchases,
        buyerFloats: await fetchFloats(agent.city),
        ...aggregation,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/mobile-config', async (req, res) => {
  const { city } = req.query;
  try {
    const { wards, wardHubs } = await placesForDistrict(city || '');
    const [products] = await pool.query('SELECT * FROM products WHERE active = 1 ORDER BY name ASC');
    const [processedProducts] = await pool.query('SELECT * FROM processed_products ORDER BY name ASC');
    const [processingCenters] = await pool.query('SELECT * FROM processing_centers ORDER BY name ASC');
    const [inputCatalog] = await pool.query('SELECT * FROM input_catalog ORDER BY name ASC');
    const trainings = await loadTrainingPrograms();
    const [surveyTemplates] = await pool.query('SELECT * FROM survey_catalog ORDER BY title ASC');
    const [certifications] = await pool.query('SELECT * FROM certification_catalog ORDER BY name ASC');
    const [clusters] = await pool.query('SELECT * FROM clusters ORDER BY company, city, ward, name');
    const farmers = await farmersForDistrict(city || '');
    const clusterContracts = await clusterContractsForDistrict(city || '');
    const [bags] = await pool.query('SELECT * FROM purchase_bags WHERE city = ? ORDER BY created_at DESC LIMIT 200', [city || '']);
    const [purchases] = await pool.query(
      `SELECT p.*, TRIM(CONCAT(COALESCE(f.first_name, ''), ' ', COALESCE(f.surname, ''))) AS farmer_name
       FROM purchases p
       LEFT JOIN farmers f ON p.farmer_code = f.farmer_code
       WHERE p.city = ? AND p.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
       ORDER BY p.created_at DESC LIMIT 200`,
      [city || '']
    );
    const aggregation = await fetchAggregation(city || '');
    const stockPurchases = await fetchStockPurchases(city || '');

    res.json({
      wards, wardHubs, products, processedProducts, processingCenters, inputCatalog, trainings, surveyTemplates, certifications, clusters, clusterContracts, farmers, bags, purchases,
      stockPurchases,
      directory: await loadFieldDirectory(),
      buyerFloats: await fetchFloats(city || ''),
      ...aggregation,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/farmers/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const city = String(req.query.city || '').trim();
  const words = q.split(/\s+/).filter(Boolean);
  if (q.length < 2) return res.json([]);
  const wordClause = `(
    LOWER(farmer_code) LIKE ?
    OR LOWER(first_name) LIKE ?
    OR LOWER(surname) LIKE ?
    OR LOWER(CONCAT(first_name, ' ', surname)) LIKE ?
    OR LOWER(IFNULL(national_id, '')) LIKE ?
    OR LOWER(IFNULL(ward, '')) LIKE ?
  )`;
  const params = [];
  for (const word of words) {
    const like = `%${word.replace(/[%_]/g, '')}%`;
    params.push(like, like, like, like, like, like);
  }
  const cityMatch = city ? districtInClause('city', city) : null;
  if (cityMatch) params.push(...cityMatch.params);
  try {
    const [rows] = await pool.query(
      `SELECT farmer_code, first_name, surname, city, ward, national_id
       FROM farmers
       WHERE ${words.map(() => wordClause).join(' AND ')}
         ${cityMatch ? `AND ${cityMatch.sql}` : ''}
       ORDER BY surname, first_name
       LIMIT 30`,
      params
    );
    res.json(await withMemberships(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/mobile-trainings', async (req, res) => {
  const city = hubBuyingDistrict(req.query.city) || String(req.query.city || '').trim();
  const match = districtInClause("COALESCE(NULLIF(t.city, ''), f.city)", city);
  try {
    const [trainings] = await pool.query(
      `SELECT t.client_uuid, t.farmer_code, t.farmer_name, t.city, t.topic, t.trainer_name, t.training_date, t.notes, t.created_at,
              f.first_name, f.surname, f.ward
       FROM trainings t
       LEFT JOIN farmers f ON t.farmer_code = f.farmer_code
       ${city ? `WHERE ${match.sql}` : ''}
       ORDER BY t.created_at DESC
       LIMIT 500`,
      city ? match.params : []
    );
    res.json({ trainings });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ================= HQ ADMIN CONSOLE ENDPOINTS =================
app.get('/api/admin/config', async (req, res) => {
  try {
    const [locations] = await pool.query('SELECT * FROM locations ORDER BY province, city, ward');
    const [wardHubs] = await pool.query('SELECT * FROM ward_hubs ORDER BY city, name');
    const [products] = await pool.query('SELECT * FROM products ORDER BY name');
    const [processedProducts] = await pool.query('SELECT * FROM processed_products ORDER BY name');
    const [processingCenters] = await pool.query('SELECT * FROM processing_centers ORDER BY city, name');
    const [inputCatalog] = await pool.query('SELECT * FROM input_catalog ORDER BY name');
    const [trainings] = await pool.query('SELECT * FROM training_catalog ORDER BY title');
    const [surveyTemplates] = await pool.query('SELECT * FROM survey_catalog ORDER BY title');
    const [certifications] = await pool.query('SELECT * FROM certification_catalog ORDER BY name');
    const [clusters] = await pool.query('SELECT * FROM clusters ORDER BY company, city, ward, name');
    const [agents] = await pool.query('SELECT id, username, password, full_name, province, city FROM field_agents ORDER BY city');
    const [appReleases] = await pool.query('SELECT * FROM app_releases ORDER BY id DESC');

    res.json({
      locations, wardHubs, products, processedProducts, processingCenters,
      inputCatalog, trainings, surveyTemplates, certifications, clusters, agents, appReleases,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/clusters', async (req, res) => {
  const company = String(req.body.company || '').trim();
  const city = String(req.body.city || '').trim();
  const ward = String(req.body.ward || '').trim();
  const name = String(req.body.name || '').trim();
  const leaderName = String(req.body.leader_name || '').trim();
  if (!COMPANIES.includes(company)) return res.status(400).json({ error: 'Choose Organic Africa, B\'Ayoba, or KaZa.' });
  if (!city || !ward) return res.status(400).json({ error: 'Choose the district and the ward. A cluster is a group inside that ward.' });
  if (!name || !leaderName) return res.status(400).json({ error: 'Enter the cluster name and the cluster leader.' });
  try {
    await pool.query(
      `INSERT INTO clusters (company, city, ward, name, leader_name) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE leader_name = VALUES(leader_name)`,
      [company, city, ward, name, leaderName]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/clusters/:id', async (req, res) => {
  const [[{ members }]] = await pool.query(
    'SELECT COUNT(*) AS members FROM farmer_memberships WHERE cluster_id = ?',
    [req.params.id]
  );
  if (Number(members) > 0) {
    return res.status(400).json({ error: 'Farmers are already in this cluster. Leave it in place.' });
  }
  await pool.query('DELETE FROM clusters WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.post('/api/admin/inputs', async (req, res) => {
  const { name, unit, unit_cost } = req.body;
  try {
    await pool.query(
      `INSERT INTO input_catalog (name, unit, unit_cost) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE unit = VALUES(unit), unit_cost = VALUES(unit_cost)`,
      [name.trim(), (unit || 'kg').trim(), Number(unit_cost || 0)]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/inputs/:id', async (req, res) => {
  await pool.query('DELETE FROM input_catalog WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.post('/api/admin/processing-centers', async (req, res) => {
  const { name, city } = req.body;
  try {
    await pool.query(
      `INSERT INTO processing_centers (name, city) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE city = VALUES(city)`,
      [name.trim(), city.trim()]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/processing-centers/:id', async (req, res) => {
  await pool.query('DELETE FROM processing_centers WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.post('/api/admin/products', async (req, res) => {
  const { name, price_per_kg } = req.body;
  try {
    await pool.query(
      `INSERT INTO products (name, price_per_kg) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE price_per_kg = VALUES(price_per_kg), active = 1`,
      [name.trim(), Number(price_per_kg || 0)]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/products/price', async (req, res) => {
  const { id, price_per_kg } = req.body;
  try {
    await pool.query('UPDATE products SET price_per_kg = ? WHERE id = ?', [Number(price_per_kg), id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/products/:id', async (req, res) => {
  await pool.query('DELETE FROM products WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.post('/api/admin/processed-products', async (req, res) => {
  const { name, source_crop, unit } = req.body;
  try {
    await pool.query(
      `INSERT INTO processed_products (name, source_crop, unit) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE source_crop = VALUES(source_crop), unit = VALUES(unit)`,
      [name.trim(), source_crop.trim(), (unit || 'Litres').trim()]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/processed-products/:id', async (req, res) => {
  await pool.query('DELETE FROM processed_products WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.post('/api/admin/locations', async (req, res) => {
  if (denyUnlessSuper(req, res)) return;
  const { province, city, ward } = req.body;
  try {
    const district = city.trim();
    await pool.query(
      'INSERT IGNORE INTO locations (province, city, ward) VALUES (?, ?, ?)',
      [province.trim(), district, ward.trim()]
    );
    if (district) {
      await pool.query(
        'INSERT IGNORE INTO ward_hubs (city, name) VALUES (?, ?)',
        [district, `${district} Ward Hub`]
      );
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/ward-hubs', async (req, res) => {
  const { city, name } = req.body;
  try {
    const district = String(city || '').trim();
    const hubName = String(name || '').trim();
    if (!district || !hubName) {
      return res.status(400).json({ error: 'Choose the district and name the ward hub.' });
    }
    await pool.query(
      'INSERT INTO ward_hubs (city, name) VALUES (?, ?)',
      [district, hubName]
    );
    res.json({ success: true });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: 'That district already has a ward hub with this name.' });
    }
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/ward-hubs/:id', async (req, res) => {
  await pool.query('DELETE FROM ward_hubs WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.delete('/api/admin/locations/district/:city', async (req, res) => {
  if (denyUnlessSuper(req, res)) return;
  const city = decodeURIComponent(req.params.city || '').trim();
  if (!city) return res.status(400).json({ error: 'Name the district to remove.' });
  await pool.query('DELETE FROM locations WHERE LOWER(city) = LOWER(?)', [city]);
  await pool.query('DELETE FROM ward_hubs WHERE LOWER(city) = LOWER(?)', [city]);
  res.json({ success: true });
});

app.delete('/api/admin/locations/:id', async (req, res) => {
  if (denyUnlessSuper(req, res)) return;
  const [rows] = await pool.query('SELECT city FROM locations WHERE id = ?', [req.params.id]);
  await pool.query('DELETE FROM locations WHERE id = ?', [req.params.id]);
  const city = rows[0]?.city;
  if (city) {
    const [[{ remaining }]] = await pool.query(
      'SELECT COUNT(*) AS remaining FROM locations WHERE LOWER(city) = LOWER(?)',
      [city]
    );
    if (Number(remaining) === 0) {
      await pool.query('DELETE FROM ward_hubs WHERE LOWER(city) = LOWER(?)', [city]);
    }
  }
  res.json({ success: true });
});

app.post('/api/admin/trainings', (req, res) => {
  upload.single('file')(req, res, async (uploadErr) => {
  if (uploadErr) {
    return res.status(400).json({ error: 'That training file could not be saved. Use a smaller PDF, image, or video.' });
  }
  const title = String(req.body.title || '').trim();
  const material_content = req.body.material_content || '';
  if (!title) return res.status(400).json({ error: 'Enter a training topic.' });
  const fileName = req.file ? req.file.originalname : null;
  const fileUrl = req.file ? `/uploads/${req.file.filename}` : null;
  const fileType = req.file ? req.file.mimetype : null;

  try {
    await pool.query(
      `INSERT INTO training_catalog (title, material_content, material_file_name, material_file_url, material_file_type)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         material_content = VALUES(material_content),
         material_file_name = COALESCE(VALUES(material_file_name), material_file_name),
         material_file_url = COALESCE(VALUES(material_file_url), material_file_url),
         material_file_type = COALESCE(VALUES(material_file_type), material_file_type)`,
      [title, material_content || '', fileName, fileUrl, fileType]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
  });
});

app.delete('/api/admin/trainings/:id', async (req, res) => {
  await pool.query('DELETE FROM training_catalog WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.post('/api/admin/surveys', async (req, res) => {
  const title = String(req.body.title || '').trim();
  const questions = Array.isArray(req.body.questions) ? req.body.questions : [];
  const clean = questions
    .map((item) => ({
      label: String(item?.label || '').trim(),
      options: Array.isArray(item?.options) ? item.options.map((option) => String(option).trim()).filter(Boolean) : [],
    }))
    .filter((item) => item.label);
  if (!title || !clean.length) {
    return res.status(400).json({ error: 'Enter a survey name and at least one question.' });
  }
  try {
    await pool.query(
      `INSERT INTO survey_catalog (title, questions) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE questions = VALUES(questions)`,
      [title, JSON.stringify(clean)]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/surveys/:id', async (req, res) => {
  await pool.query('DELETE FROM survey_catalog WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.post('/api/admin/certifications', async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Enter the certification name.' });
  try {
    await pool.query(
      'INSERT INTO certification_catalog (name) VALUES (?) ON DUPLICATE KEY UPDATE name = VALUES(name)',
      [name]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/certifications/:id', async (req, res) => {
  await pool.query('DELETE FROM certification_catalog WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.post('/api/admin/agents', async (req, res) => {
  const { password } = req.body;
  try {
    const fullName = String(req.body.full_name || req.body.username || '').trim().replace(/\s+/g, ' ');
    const pin = String(password || '').trim();
    const asked = String(req.body.city || '').trim();
    if (!fullName || !pin || !asked) {
      return res.status(400).json({ error: 'Enter the person\'s name, a PIN, and the district this login is for.' });
    }
    const hubName = canonicalFinalHub(asked);
    const [places] = hubName
      ? [[]]
      : await pool.query('SELECT province, city FROM locations WHERE LOWER(city) = LOWER(?) LIMIT 1', [asked]);
    if (!hubName && !places.length) {
      return res.status(400).json({ error: 'Choose a district that is already in Locations, or a final hub.' });
    }
    const city = hubName || places[0].city;
    const province = hubName ? 'Final hub' : places[0].province;
    const signIn = fullName.toLowerCase();
    await pool.query(
      `INSERT INTO field_agents (username, password, full_name, province, city)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE password = VALUES(password), full_name = VALUES(full_name), province = VALUES(province), city = VALUES(city)`,
      [signIn, pin, fullName, province, city]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/agents/:id', async (req, res) => {
  await pool.query('DELETE FROM field_agents WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.post('/api/admin/floats', async (req, res) => {
  const issuedTo = String(req.body.issued_to || '').trim().replace(/\s+/g, ' ');
  const city = String(req.body.city || '').trim();
  const amount = Number(req.body.amount);
  const notes = String(req.body.notes || '').trim();
  const issuedAt = String(req.body.issued_at || '').trim().replace('T', ' ');
  if (!issuedTo || !city || canonicalFinalHub(city) || !(amount > 0)) {
    return res.status(400).json({ error: 'Choose the person, the district they are going to, and an amount greater than 0.' });
  }
  try {
    const [open] = await pool.query(
      'SELECT id FROM buyer_floats WHERE status = ? AND LOWER(issued_to) = LOWER(?) LIMIT 1',
      ['open', issuedTo]
    );
    if (open.length) {
      return res.status(400).json({ error: `${issuedTo} already has buying cash out. Record what they brought back before issuing more.` });
    }
    await pool.query(
      'INSERT INTO buyer_floats (city, issued_to, amount_issued, issued_at, notes, status) VALUES (?, ?, ?, ?, ?, ?)',
      [city, issuedTo, amount, issuedAt || new Date(), notes || null, 'open']
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/floats/:id/return', async (req, res) => {
  const amount = Number(req.body.amount_returned);
  const notes = String(req.body.return_notes || '').trim();
  if (!Number.isFinite(amount) || amount < 0) {
    return res.status(400).json({ error: 'Enter the cash brought back. Use 0 if none came back.' });
  }
  try {
    const [rows] = await pool.query('SELECT id, status FROM buyer_floats WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Cash issue not found.' });
    if (rows[0].status === 'closed') return res.status(400).json({ error: 'This cash issue is already closed.' });
    await pool.query(
      'UPDATE buyer_floats SET amount_returned = ?, returned_at = ?, return_notes = ?, status = ? WHERE id = ?',
      [amount, new Date(), notes || null, 'closed', req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/bags/flag', async (req, res) => {
  const { bag_code, bag_status, issue_note } = req.body;
  try {
    await pool.query(
      'UPDATE purchase_bags SET bag_status = ?, issue_note = ? WHERE bag_code = ?',
      [bag_status || 'Error / Rejected', issue_note || '', bag_code]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ================= BULK EXCEL IMPORT ENDPOINT =================
app.post('/api/admin/import', async (req, res) => {
  const { type, rows = [], defaultCrop = '', quantityTarget = 'buying', fallbackTitle = '' } = req.body;
  if (!type || !Array.isArray(rows) || rows.length === 0) {
    return res.status(400).json({ error: 'Import type and non-empty rows are required.' });
  }

  const conn = await pool.getConnection();
  let importedFarmers = 0;
  let importedRecords = 0;
  let skippedRows = 0;
  const skippedNames = new Set();

  try {
    await conn.beginTransaction();

    const resolveFarmer = async (row) => {
      const code = String(row.farmer_code || '').trim();
      const explicit = String(row.farmer_name || '').trim();
      const built = `${row.first_name || ''} ${row.surname || ''}`.trim();
      const typedName = explicit || built;
      const city = String(row.city || '').trim();
      const nationalId = String(row.national_id || '').trim();
      const asFarmer = (match, name) => ({
        code: match.farmer_code,
        name: name || `${match.first_name || ''} ${match.surname || ''}`.trim(),
        city: match.city || city,
      });
      if (code) {
        const [found] = await conn.query(
          'SELECT farmer_code, first_name, surname, city FROM farmers WHERE farmer_code = ? LIMIT 1',
          [code]
        );
        const match = found[0];
        return {
          code,
          name: typedName || (match ? `${match.first_name || ''} ${match.surname || ''}`.trim() : ''),
          city: city || match?.city || '',
        };
      }
      if (nationalId && nationalId.toUpperCase() !== 'N/A') {
        const [found] = await conn.query(
          `SELECT farmer_code, first_name, surname, city FROM farmers
           WHERE REPLACE(UPPER(national_id), ' ', '') = REPLACE(UPPER(?), ' ', '')
           LIMIT 2`,
          [nationalId]
        );
        if (found.length === 1) return asFarmer(found[0], typedName);
      }
      if (!typedName) return null;
      const onlyOne = (found) => (found.length === 1 ? asFarmer(found[0]) : null);
      if (city) {
        const [inCity] = await conn.query(
          `SELECT farmer_code, first_name, surname, city FROM farmers
           WHERE LOWER(TRIM(CONCAT(first_name, ' ', surname))) = LOWER(?)
             AND LOWER(TRIM(city)) = LOWER(?)
           LIMIT 2`,
          [typedName, city]
        );
        const hit = onlyOne(inCity);
        if (hit) return hit;
      }
      const [found] = await conn.query(
        `SELECT farmer_code, first_name, surname, city FROM farmers
         WHERE LOWER(TRIM(CONCAT(first_name, ' ', surname))) = LOWER(?)
         LIMIT 2`,
        [typedName]
      );
      const hit = onlyOne(found);
      if (hit) return hit;
      skippedNames.add(typedName);
      return null;
    };
    const seqMap = {};

    const nextGrowerCode = async (district, ward) => {
      const d2 = getDistrict2Code(district);
      const wNum = getWardNumberStr(ward);
      const key = `A${d2}${wNum}`;
      if (!seqMap[key]) {
        const [[{ cnt }]] = await conn.query(
          'SELECT COUNT(*) AS cnt FROM farmers WHERE farmer_code LIKE ?',
          [`${key}-%`]
        );
        seqMap[key] = cnt;
      }
      seqMap[key] += 1;
      return `${key}-${String(seqMap[key]).padStart(4, '0')}`;
    };

    const [productRows] = await conn.query('SELECT name FROM products WHERE active = 1');
    const [inputRows] = await conn.query('SELECT name FROM input_catalog');
    const productNames = productRows.map((row) => row.name);
    const inputNames = inputRows.map((row) => row.name);
    const usesInputs = quantityTarget === 'inputs';
    const officialNames = usesInputs ? inputNames : productNames;
    const chosenName = listedName(defaultCrop, officialNames);

    const nameForRow = (raw) => {
      const typed = String(raw || '').trim();
      if (typed) {
        const official = listedName(typed, officialNames);
        if (!official) {
          skippedNames.add(typed);
          return null;
        }
        return official;
      }
      if (!chosenName) {
        skippedNames.add('(blank)');
        return null;
      }
      return chosenName;
    };

    if (type === 'consolidated') {
      for (const r of rows) {
        const rawCode = String(r.farmer_code || '').trim();
        const province = String(r.province || '').trim();
        const district = String(r.city || '').trim();
        const wardRaw = String(r.ward || '').trim();

        if (province.toUpperCase() === 'TOTAL' || (!rawCode && !r.first_name && !district)) continue;

        const wardFormatted = wardRaw ? (wardRaw.toLowerCase().includes('ward') ? wardRaw : `Ward ${wardRaw}`) : '';

        if (province && district && wardFormatted) {
          await conn.query('INSERT IGNORE INTO locations (province, city, ward) VALUES (?, ?, ?)', [province, district, wardFormatted]);
        }

        const farmerCode = rawCode || (await nextGrowerCode(district, wardRaw));
        const firstName = String(r.first_name || r.remarks || 'Group Plot').trim();
        const surname = String(r.surname || (r.first_name ? '' : 'IRRB')).trim();
        const gender = String(r.gender || '').trim().toLowerCase() === 'female' ? 'Female' : 'Male';
        const hectares = cleanNumber(r.hectares);

        await conn.query(
          `INSERT INTO farmers
          (client_uuid, farmer_code, first_name, surname, gender, marital_status, date_of_birth, national_id, cell_number, hectares, remarks, ward, city, province, has_bank_details, bank_name, account_number, farmer_type, certifications)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            first_name = IF(VALUES(first_name) IN ('', 'Group', 'Group Plot'), first_name, VALUES(first_name)),
            surname = IF(VALUES(surname) IN ('', 'IRRB'), surname, VALUES(surname)),
            date_of_birth = COALESCE(NULLIF(VALUES(date_of_birth), ''), date_of_birth),
            cell_number = COALESCE(NULLIF(VALUES(cell_number), ''), cell_number),
            hectares = IF(VALUES(hectares) > 0, VALUES(hectares), hectares),
            remarks = COALESCE(NULLIF(VALUES(remarks), ''), remarks),
            ward = COALESCE(NULLIF(VALUES(ward), ''), ward),
            city = COALESCE(NULLIF(VALUES(city), ''), city),
            farmer_type = COALESCE(NULLIF(VALUES(farmer_type), ''), farmer_type),
            certifications = IF(VALUES(certifications) IN ('', '[]'), certifications, VALUES(certifications))`,
          [
            crypto.randomUUID(), farmerCode, firstName, surname, gender,
            String(r.marital_status || 'Single').trim(), normalizeBirthDate(r.date_of_birth),
            String(r.national_id || 'N/A').trim(), String(r.cell_number || '').trim(),
            hectares, String(r.remarks || '').trim(), wardFormatted, district, province,
            r.bank_name || r.account_number ? 1 : 0, r.bank_name || null, r.account_number || null,
            normalizeFarmerType(r.farmer_type), normalizeCertList(r.certifications),
          ]
        );
        await rememberCertifications(conn, normalizeCertList(r.certifications));
        importedFarmers++;

        const qty = cleanNumber(r.quantity);
        const val = cleanNumber(r.value);
        if (qty > 0 || val > 0) {
          const rowName = nameForRow(r.produce_name);
          if (rowName) {
            const unitRate = qty > 0 && val > 0 ? Number((val / qty).toFixed(4)) : 0;
            if (quantityTarget === 'inputs') {
              await conn.query(
                `INSERT INTO input_supplies (client_uuid, farmer_code, city, input_name, quantity, unit, unit_cost, total_value, supply_type, supplied_at, notes)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [crypto.randomUUID(), farmerCode, district, rowName, qty, 'Units', unitRate, val, 'Grant', new Date().toISOString().slice(0, 10), String(r.remarks || '').trim()]
              );
            } else {
              await conn.query(
                `INSERT INTO purchases (client_uuid, farmer_code, city, produce_name, weight_kg, price_per_kg, total_payment, purchased_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [crypto.randomUUID(), farmerCode, district, rowName, qty, unitRate, val, new Date().toISOString().slice(0, 10)]
              );
            }
            importedRecords++;
          }
        }
      }
      await conn.commit();
      const skipped = [...skippedNames];
      const skipNote = skipped.length ? ` Skipped names that are not on the list: ${skipped.join(', ')}.` : '';
      return res.json({
        success: true,
        importedCount: importedFarmers,
        details: `${importedFarmers} farmers & ${importedRecords} ${quantityTarget} records imported.${skipNote}`,
        skippedNames: skipped,
      });
    }

    if (type === 'farmers') {
      for (const r of rows) {
        if (String(r.province || '').toUpperCase() === 'TOTAL') continue;
        if (!r.first_name && !r.surname && !r.farmer_code) continue;
        const city = String(r.city || 'Kadoma').trim();
        const code = String(r.farmer_code || '').trim() || (await nextGrowerCode(city, r.ward || '1'));
        const wardRaw = String(r.ward || '').trim();
        const wardFormatted = wardRaw ? (wardRaw.toLowerCase().includes('ward') ? wardRaw : `Ward ${wardRaw}`) : '';

        if (r.province && city && wardFormatted) {
          await conn.query('INSERT IGNORE INTO locations (province, city, ward) VALUES (?, ?, ?)', [String(r.province).trim(), city, wardFormatted]);
        }

        await conn.query(
          `INSERT INTO farmers
          (client_uuid, farmer_code, first_name, surname, gender, marital_status, date_of_birth, national_id, cell_number, hectares, remarks, ward, city, province, has_bank_details, bank_name, account_number, farmer_type, certifications)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            first_name = IF(VALUES(first_name) IN ('', 'Group'), first_name, VALUES(first_name)),
            surname = IF(VALUES(surname) = '', surname, VALUES(surname)),
            date_of_birth = COALESCE(NULLIF(VALUES(date_of_birth), ''), date_of_birth),
            farmer_type = COALESCE(NULLIF(VALUES(farmer_type), ''), farmer_type),
            certifications = IF(VALUES(certifications) IN ('', '[]'), certifications, VALUES(certifications)),
            ward = IF(VALUES(ward) = '', ward, VALUES(ward)),
            city = IF(VALUES(city) = '', city, VALUES(city))`,
          [
            crypto.randomUUID(), code, String(r.first_name || 'Group').trim(), String(r.surname || '').trim(),
            String(r.gender || '').toLowerCase() === 'female' ? 'Female' : 'Male',
            String(r.marital_status || 'Single').trim(), normalizeBirthDate(r.date_of_birth),
            String(r.national_id || 'N/A').trim(), String(r.cell_number || '').trim(),
            cleanNumber(r.hectares), String(r.remarks || '').trim(),
            wardFormatted, city, String(r.province || '').trim(),
            r.bank_name || r.account_number ? 1 : 0, r.bank_name || null, r.account_number || null,
            normalizeFarmerType(r.farmer_type), normalizeCertList(r.certifications),
          ]
        );
        await rememberCertifications(conn, normalizeCertList(r.certifications));
        importedRecords++;
      }
    } else if (type === 'buying') {
      for (const r of rows) {
        const w = cleanNumber(r.weight_kg);
        const tot = cleanNumber(r.total_payment);
        const farmer = await resolveFarmer(r);
        if (!farmer || (w <= 0 && tot <= 0)) {
          skippedRows += 1;
          continue;
        }
        const typedName = String(r.produce_name || '').trim();
        const produce = listedName(typedName, productNames) || typedName;
        if (!produce) {
          skippedRows += 1;
          continue;
        }
        const p = cleanNumber(r.price_per_kg) || (w > 0 && tot > 0 ? Number((tot / w).toFixed(4)) : 0);
        const finalTot = tot > 0 ? tot : Number((w * p).toFixed(2));
        await conn.query(
          `INSERT INTO purchases (client_uuid, farmer_code, city, produce_name, weight_kg, price_per_kg, total_payment, purchased_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [crypto.randomUUID(), farmer.code, String(r.city || farmer.city || '').trim(), produce, w, p, finalTot, r.purchased_at ? String(r.purchased_at) : new Date().toISOString().slice(0, 10)]
        );
        importedRecords++;
      }
    } else if (type === 'trainings') {
      for (const r of rows) {
        const topic = String(r.topic || fallbackTitle || '').trim();
        const farmer = await resolveFarmer(r);
        if (!farmer || !topic) {
          skippedRows += 1;
          continue;
        }
        await conn.query(
          `INSERT INTO trainings (client_uuid, farmer_code, farmer_name, city, topic, trainer_name, training_date, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(), farmer.code, farmer.name,
            String(r.city || farmer.city || '').trim(), topic,
            String(r.trainer_name || '').trim(),
            String(r.training_date || new Date().toISOString().slice(0, 10)).trim(),
            String(r.notes || '').trim(),
          ]
        );
        importedRecords++;
      }
    } else if (type === 'activities') {
      for (const r of rows) {
        const activity = String(r.activity_name || '').trim();
        const farmer = await resolveFarmer(r);
        if (!farmer || !activity) {
          skippedRows += 1;
          continue;
        }
        await conn.query(
          `INSERT INTO field_activities (client_uuid, farmer_code, city, activity_name, crop_name, activity_date, notes, officer_name)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(), farmer.code, String(r.city || farmer.city || '').trim(),
            activity, String(r.crop_name || '').trim(),
            String(r.activity_date || new Date().toISOString().slice(0, 10)).trim(),
            String(r.notes || '').trim(), String(r.officer_name || '').trim(),
          ]
        );
        importedRecords++;
      }
    } else if (type === 'mappings') {
      for (const r of rows) {
        const hectares = cleanNumber(r.hectares);
        const farmer = await resolveFarmer(r);
        if (!farmer || hectares <= 0) {
          skippedRows += 1;
          continue;
        }
        await conn.query(
          `INSERT INTO farm_mappings (client_uuid, farmer_code, city, coordinates, point_count, area_hectares)
           VALUES (?, ?, ?, '[]', 0, ?)`,
          [crypto.randomUUID(), farmer.code, String(r.city || farmer.city || '').trim(), hectares]
        );
        await conn.query('UPDATE farmers SET hectares = ? WHERE farmer_code = ?', [hectares, farmer.code]);
        importedRecords++;
      }
    } else if (type === 'contracts') {
      for (const r of rows) {
        const farmer = await resolveFarmer(r);
        if (!farmer) {
          skippedRows += 1;
          continue;
        }
        await conn.query(
          `INSERT INTO farmer_contracts
           (client_uuid, farmer_code, farmer_name, national_id, cell_number, province, city, ward, officer_name, signed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(), farmer.code, farmer.name,
            String(r.national_id || '').trim(), String(r.cell_number || '').trim(),
            String(r.province || '').trim(), String(r.city || farmer.city || '').trim(),
            String(r.ward || '').trim(), String(r.officer_name || '').trim(),
            String(r.signed_at || new Date().toISOString().slice(0, 10)).trim(),
          ]
        );
        importedRecords++;
      }
    } else if (type === 'surveys') {
      for (const r of rows) {
        const title = String(r.survey_title || fallbackTitle || 'Survey').trim();
        const farmer = await resolveFarmer(r);
        if (!farmer || !title) {
          skippedRows += 1;
          continue;
        }
        const answers = {};
        String(r.answers || '').split(/\n|\|/).map((part) => part.trim()).filter(Boolean).forEach((part) => {
          const splitAt = part.indexOf(':');
          if (splitAt > 0) answers[part.slice(0, splitAt).trim()] = part.slice(splitAt + 1).trim();
          else answers.Answer = part;
        });
        await conn.query(
          `INSERT INTO surveys (client_uuid, farmer_code, city, survey_title, growth_stage, pest_pressure, answers, general_notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(), farmer.code, String(r.city || farmer.city || '').trim(),
            title, String(r.growth_stage || '').trim(), String(r.pest_pressure || '').trim(),
            JSON.stringify(answers), String(r.notes || '').trim(),
          ]
        );
        importedRecords++;
      }
    } else if (type === 'processing') {
      for (const r of rows) {
        const step = normalizeProcessStep(r.step);
        if (!step) {
          skippedRows += 1;
          if (r.step) skippedNames.add(String(r.step).trim());
          continue;
        }
        await conn.query(
          `INSERT INTO processing_steps
           (client_uuid, step, city, crop, ref_code, qty_in, unit_in, qty_out, unit_out, vehicle_plate, place_from, place_to, worked_on, notes, recorded_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(), step, String(r.city || '').trim(), String(r.crop || '').trim(),
            String(r.ref_code || '').trim(), cleanNumber(r.qty_in), String(r.unit_in || 'kg').trim() || 'kg',
            cleanNumber(r.qty_out), String(r.unit_out || 'kg').trim() || 'kg',
            String(r.vehicle_plate || '').trim(), String(r.place_from || '').trim(), String(r.place_to || '').trim(),
            String(r.worked_on || new Date().toISOString().slice(0, 10)).trim(),
            String(r.notes || '').trim(), String(r.recorded_by || '').trim(),
          ]
        );
        importedRecords++;
      }
    } else if (type === 'inputs') {
      for (const r of rows) {
        const qty = cleanNumber(r.quantity);
        const farmer = await resolveFarmer(r);
        if (!farmer || qty <= 0) {
          skippedRows += 1;
          continue;
        }
        const typedName = String(r.input_name || '').trim();
        const inputName = listedName(typedName, inputNames) || typedName;
        if (!inputName) {
          skippedRows += 1;
          continue;
        }
        const val = cleanNumber(r.total_value);
        const cost = cleanNumber(r.unit_cost) || (qty > 0 && val > 0 ? Number((val / qty).toFixed(4)) : 0);
        const finalVal = val > 0 ? val : Number((qty * cost).toFixed(2));
        await conn.query(
          `INSERT INTO input_supplies (client_uuid, farmer_code, city, input_name, quantity, unit, unit_cost, total_value, supply_type, supplied_at, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [crypto.randomUUID(), farmer.code, String(r.city || farmer.city || '').trim(), inputName, qty, String(r.unit || 'kg').trim(), cost, finalVal, String(r.supply_type || 'Grant').trim(), String(r.supplied_at || new Date().toISOString().slice(0, 10)).trim(), String(r.notes || '').trim()]
        );
        importedRecords++;
      }
    }

    await conn.commit();
    const skipped = [...skippedNames];
    const skipNote = skipped.length ? ` Skipped names that are not on the list: ${skipped.join(', ')}.` : '';
    const rowNote = skippedRows ? ` ${skippedRows} rows were left out because a required column was empty or the farmer could not be matched.` : '';
    res.json({
      success: true,
      importedCount: type === 'consolidated' ? importedFarmers : importedRecords,
      skippedNames: skipped,
      details: `${type === 'consolidated' ? importedFarmers : importedRecords} rows saved.${skipNote}${rowNote}`,
    });
  } catch (err) {
    await conn.rollback();
    console.error('Import Error:', err);
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

// ================= OFFLINE-TO-ONLINE SYNC =================
app.post('/api/sync', async (req, res) => {
  const {
    farmers = [],
    mappings = [],
    purchases = [],
    trainings = [],
    processing = [],
    processSteps = [],
    inputSupplies = [],
    loadings = [],
    offloads = [],
    cleanings = [],
    extractions = [],
    dispatches = [],
    fieldActivities = [],
    contracts = [],
    surveys = [],
  } = req.body;

  const syncedUuids = [];
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    for (const f of farmers) {
      await conn.query(
        `INSERT INTO farmers 
        (client_uuid, farmer_code, first_name, surname, gender, marital_status, date_of_birth, national_id, cell_number, remarks, ward, city, province, has_bank_details, bank_name, account_number, farmer_type, certifications)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          first_name = VALUES(first_name),
          surname = VALUES(surname),
          gender = VALUES(gender),
          marital_status = VALUES(marital_status),
          date_of_birth = VALUES(date_of_birth),
          national_id = VALUES(national_id),
          cell_number = VALUES(cell_number),
          ward = VALUES(ward),
          has_bank_details = VALUES(has_bank_details),
          bank_name = VALUES(bank_name),
          account_number = VALUES(account_number),
          farmer_type = VALUES(farmer_type),
          certifications = VALUES(certifications)`,
        [
          f.client_uuid, f.farmer_code, f.first_name, f.surname,
          f.gender || 'Male', f.marital_status || 'Single', f.date_of_birth || '',
          f.national_id, f.cell_number || '', f.remarks || '',
          f.ward || '', f.city || '', f.province || '',
          f.has_bank_details ? 1 : 0, f.bank_name || null, f.account_number || null,
          ['Organic', 'Inorganic', 'Both'].includes(f.farmer_type) ? f.farmer_type : '',
          JSON.stringify(Array.isArray(f.certifications) ? f.certifications : []),
        ]
      );
      await saveMemberships(conn, f.farmer_code, f.memberships);
      syncedUuids.push(f.client_uuid);
    }

    // Save Farm Mapping AND automatically update farmer's hectares!
    for (const m of mappings) {
      const ha = Number(m.area_hectares || 0);
      await conn.query(
        `INSERT IGNORE INTO farm_mappings (client_uuid, farmer_code, city, coordinates, point_count, area_hectares)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [m.client_uuid, m.farmer_code, m.city || '', JSON.stringify(m.coordinates || []), m.point_count || 0, ha]
      );
      if (ha > 0 && m.farmer_code) {
        await conn.query(
          'UPDATE farmers SET hectares = ? WHERE farmer_code = ?',
          [ha, m.farmer_code]
        );
      }
      syncedUuids.push(m.client_uuid);
    }

    for (const p of purchases) {
      await conn.query(
        `INSERT IGNORE INTO purchases (client_uuid, farmer_code, city, company, lot_code, produce_name, weight_kg, price_per_kg, total_payment, purchased_at, buying_time, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          p.client_uuid, p.farmer_code, p.city || '', p.company || null, p.lot_code || null,
          p.produce_name || 'Rosella', p.weight_kg, p.price_per_kg, p.total_payment,
          p.purchased_at || new Date().toISOString(), p.buying_time || null, recordedBy(p),
        ]
      );

      if (Array.isArray(p.bags_detail)) {
        for (const b of p.bags_detail) {
          await conn.query(
            `INSERT IGNORE INTO purchase_bags
            (client_uuid, bag_code, purchase_uuid, farmer_code, city, company, produce_name, bag_number, weight_kg, price_per_kg, recorded_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              b.client_uuid || `${p.client_uuid}-B${b.bag_number}`, b.bag_code, p.client_uuid,
              p.farmer_code, p.city || '', p.company || null, p.produce_name || 'Rosella', b.bag_number, b.weight_kg, p.price_per_kg,
              recordedBy(b) || recordedBy(p),
            ]
          );
        }
      }

      syncedUuids.push(p.client_uuid);
    }

    for (const inp of inputSupplies) {
      await conn.query(
        `INSERT IGNORE INTO input_supplies
        (client_uuid, farmer_code, city, input_name, quantity, unit, unit_cost, total_value, supply_type, supplied_at, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          inp.client_uuid, inp.farmer_code, inp.city || '', inp.input_name,
          inp.quantity, inp.unit || 'kg', inp.unit_cost || 0, inp.total_value || 0,
          inp.supply_type || 'Grant', inp.supplied_at || new Date().toISOString(), inp.notes || '',
        ]
      );
      syncedUuids.push(inp.client_uuid);
    }

    for (const t of trainings) {
      await conn.query(
        `INSERT INTO trainings (client_uuid, farmer_code, farmer_name, city, topic, trainer_name, training_date, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           farmer_name = IF(VALUES(farmer_name) = '', farmer_name, VALUES(farmer_name))`,
        [t.client_uuid, t.farmer_code, String(t.farmer_name || '').trim(), t.city || '', t.topic, t.trainer_name || '', t.training_date || '', t.notes || '']
      );
      syncedUuids.push(t.client_uuid);
    }

    for (const activity of fieldActivities) {
      if (!activity.client_uuid || !activity.farmer_code || !activity.activity_name) continue;
      await conn.query(
        `INSERT IGNORE INTO field_activities
         (client_uuid, farmer_code, city, company, activity_name, crop_name, activity_date, notes, officer_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          activity.client_uuid, activity.farmer_code, activity.city || '', activity.company || null,
          String(activity.activity_name).slice(0, 100),
          activity.crop_name || '',
          activity.activity_date || '',
          activity.notes || '',
          activity.officer_name || '',
        ]
      );
      syncedUuids.push(activity.client_uuid);
    }

    for (const pr of processing) {
      if (!pr.client_uuid || !pr.batch_code) continue;
      await conn.query(
        `INSERT INTO processing_batches 
         (client_uuid, batch_code, bag_code, farmer_code, city, processing_center, processed_product, intake_weighing, quality_grading, milling_drying, packaging, package_weight_kg, package_unit, dispatch_gmb, bag_status, issue_note, raw_crop, raw_weight_kg, steps_done, recorded_by, worked_on)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           bag_code = VALUES(bag_code), processing_center = VALUES(processing_center),
           processed_product = VALUES(processed_product), intake_weighing = VALUES(intake_weighing),
           quality_grading = VALUES(quality_grading), milling_drying = VALUES(milling_drying),
           packaging = VALUES(packaging), package_weight_kg = VALUES(package_weight_kg),
           package_unit = VALUES(package_unit), dispatch_gmb = VALUES(dispatch_gmb),
           bag_status = VALUES(bag_status), issue_note = VALUES(issue_note),
           raw_crop = VALUES(raw_crop), raw_weight_kg = VALUES(raw_weight_kg),
           steps_done = VALUES(steps_done), recorded_by = VALUES(recorded_by),
           worked_on = VALUES(worked_on)`,
        [
          pr.client_uuid, pr.batch_code, pr.bag_code || null, pr.farmer_code || '', pr.city || '',
          pr.processing_center || pr.city || '', pr.processed_product || '',
          Number(pr.raw_weight_kg || 0) > 0 ? 1 : (pr.intake_weighing ? 1 : 0),
          pr.quality_grading ? 1 : 0,
          Number(pr.package_weight_kg || 0) > 0 ? 1 : (pr.milling_drying ? 1 : 0),
          Number(pr.package_weight_kg || 0) > 0 ? 1 : (pr.packaging ? 1 : 0),
          pr.package_weight_kg || 0, pr.package_unit || 'kg',
          pr.dispatch_gmb ? 1 : 0, pr.bag_status || 'OK', pr.issue_note || null,
          pr.raw_crop || '', pr.raw_weight_kg || 0,
          typeof pr.steps_done === 'string' ? pr.steps_done : JSON.stringify(pr.steps_done || []),
          pr.recorded_by || '', pr.worked_on || '',
        ]
      );

      if (pr.bag_code) {
        const nextBagStatus =
          pr.bag_status === 'Error' ? 'Error / Rejected' : pr.dispatch_gmb ? 'Dispatched' : 'Processed';
        await conn.query(
          'UPDATE purchase_bags SET bag_status = ?, issue_note = COALESCE(NULLIF(?, ""), issue_note) WHERE bag_code = ?',
          [nextBagStatus, pr.issue_note || '', pr.bag_code]
        );
      }

      syncedUuids.push(pr.client_uuid);
    }

    for (const step of processSteps) {
      if (!step.client_uuid || !step.step) continue;
      await conn.query(
        `INSERT INTO processing_steps
         (client_uuid, step, city, company, crop, ref_code, loading_uuid, qty_in, unit_in, qty_out, unit_out, vehicle_plate, place_from, place_to, worked_on, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           company = VALUES(company), crop = VALUES(crop), qty_in = VALUES(qty_in), qty_out = VALUES(qty_out),
           unit_out = VALUES(unit_out), vehicle_plate = VALUES(vehicle_plate),
           place_from = VALUES(place_from), place_to = VALUES(place_to),
           worked_on = VALUES(worked_on), notes = VALUES(notes),
           loading_uuid = VALUES(loading_uuid),
           recorded_by = COALESCE(NULLIF(VALUES(recorded_by), ''), recorded_by)`,
        [
          step.client_uuid, String(step.step).slice(0, 30), step.city || '', step.company || null, step.crop || '',
          step.ref_code || '', step.loading_uuid || '',
          cleanNumber(step.qty_in), step.unit_in || 'kg', cleanNumber(step.qty_out), step.unit_out || 'kg',
          String(step.vehicle_plate || '').trim().toUpperCase(),
          step.place_from || '', step.place_to || '',
          step.worked_on || '', step.notes || '', step.recorded_by || '',
        ]
      );
      syncedUuids.push(step.client_uuid);
    }

    for (const l of loadings) {
      if (!l.client_uuid) continue;
      const fromLevel = l.from_level === 'ward_hub' ? 'ward_hub' : 'collection';
      const toLevel = fromLevel === 'ward_hub' ? 'final_hub' : 'ward_hub';
      const plate = String(l.vehicle_plate || '').trim().toUpperCase() || 'UNKNOWN';
      const kg = cleanNumber(l.kg_loaded);
      await conn.query(
        `INSERT INTO agg_loadings
         (client_uuid, city, produce_name, from_level, from_ward, to_level, to_ward, vehicle_plate, destination_hub, load_lat, load_lng, kg_loaded, loaded_at, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           vehicle_plate = VALUES(vehicle_plate), destination_hub = VALUES(destination_hub),
           to_ward = VALUES(to_ward), from_ward = VALUES(from_ward),
           load_lat = VALUES(load_lat), load_lng = VALUES(load_lng),
           kg_loaded = VALUES(kg_loaded), loaded_at = VALUES(loaded_at), notes = VALUES(notes),
           recorded_by = COALESCE(NULLIF(VALUES(recorded_by), ''), recorded_by)`,
        [
          l.client_uuid, l.city || '', l.produce_name || 'Unknown', fromLevel, l.from_ward || '',
          toLevel, String(l.to_ward || '').trim() || (toLevel === 'ward_hub' ? (l.from_ward || '') : ''), plate,
          String(l.destination_hub || '').trim(), cleanCoord(l.load_lat), cleanCoord(l.load_lng), kg,
          l.loaded_at || new Date().toISOString().slice(0, 10), l.notes || '', recordedBy(l),
        ]
      );
      syncedUuids.push(l.client_uuid);
    }

    for (const o of offloads) {
      if (!o.client_uuid || !o.loading_uuid) continue;
      const kgOff = Math.max(0, cleanNumber(o.kg_offloaded));
      await conn.query(
        `INSERT INTO agg_offloads
         (client_uuid, loading_uuid, city, produce_name, offload_level, offload_ward, vehicle_plate, destination_hub, dest_lat, dest_lng, kg_loaded, kg_offloaded, offloaded_at, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           kg_offloaded = VALUES(kg_offloaded), destination_hub = VALUES(destination_hub),
           dest_lat = VALUES(dest_lat), dest_lng = VALUES(dest_lng),
           notes = VALUES(notes), offloaded_at = VALUES(offloaded_at),
           recorded_by = COALESCE(NULLIF(VALUES(recorded_by), ''), recorded_by)`,
        [
          o.client_uuid, o.loading_uuid, o.city || '', o.produce_name || '',
          o.offload_level || '', o.offload_ward || '', String(o.vehicle_plate || '').trim().toUpperCase(),
          String(o.destination_hub || '').trim(), cleanCoord(o.dest_lat), cleanCoord(o.dest_lng),
          cleanNumber(o.kg_loaded), kgOff, o.offloaded_at || new Date().toISOString().slice(0, 10), o.notes || '',
          recordedBy(o),
        ]
      );
      syncedUuids.push(o.client_uuid);
    }

    for (const c of cleanings) {
      if (!c.client_uuid) continue;
      const input = cleanNumber(c.kg_input);
      const stones = cleanNumber(c.kg_stones);
      const chaff = cleanNumber(c.kg_chaff);
      await conn.query(
        `INSERT INTO agg_cleanings
         (client_uuid, city, produce_name, hub_name, kg_input, kg_stones, kg_chaff, kg_clean, cleaned_at, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           kg_input = VALUES(kg_input), kg_stones = VALUES(kg_stones), kg_chaff = VALUES(kg_chaff), kg_clean = VALUES(kg_clean),
           recorded_by = COALESCE(NULLIF(VALUES(recorded_by), ''), recorded_by)`,
        [
          c.client_uuid, c.city || '', c.produce_name || 'Unknown', c.hub_name || '',
          input, stones, chaff, cleanNumber(c.kg_clean != null ? c.kg_clean : input - stones - chaff),
          c.cleaned_at || new Date().toISOString().slice(0, 10), c.notes || '', recordedBy(c),
        ]
      );
      syncedUuids.push(c.client_uuid);
    }

    for (const e of extractions) {
      if (!e.client_uuid) continue;
      const input = cleanNumber(e.kg_input);
      const seed = cleanNumber(e.seed_kg);
      const outputItem = ['oil', 'powder', 'meal', 'bale'].includes(e.output_item) ? e.output_item : 'oil';
      await conn.query(
        `INSERT INTO agg_extractions
         (client_uuid, city, produce_name, hub_name, kg_input, oil_litres, seed_kg, output_item, bale_count, cake_kg, slug_kg, farm_seed_kg, sort_black_kg, sort_white_kg, processed_at, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE kg_input = VALUES(kg_input), oil_litres = VALUES(oil_litres), seed_kg = VALUES(seed_kg),
           output_item = VALUES(output_item), bale_count = VALUES(bale_count),
           cake_kg = VALUES(cake_kg), slug_kg = VALUES(slug_kg), farm_seed_kg = VALUES(farm_seed_kg),
           sort_black_kg = VALUES(sort_black_kg), sort_white_kg = VALUES(sort_white_kg),
           recorded_by = COALESCE(NULLIF(VALUES(recorded_by), ''), recorded_by)`,
        [
          e.client_uuid, e.city || '', e.produce_name || 'Unknown', e.hub_name || '',
          input, cleanNumber(e.oil_litres), seed, outputItem, cleanNumber(e.bale_count),
          cleanNumber(e.cake_kg), cleanNumber(e.slug_kg), cleanNumber(e.farm_seed_kg),
          cleanNumber(e.sort_black_kg), cleanNumber(e.sort_white_kg),
          e.processed_at || new Date().toISOString().slice(0, 10), e.notes || '', recordedBy(e),
        ]
      );
      syncedUuids.push(e.client_uuid);
    }

    for (const d of dispatches) {
      if (!d.client_uuid) continue;
      const quantity = cleanNumber(d.quantity);
      const allowedItems = ['seed', 'produce', 'oil', 'powder', 'meal', 'bale', 'cake', 'slug', 'farmseed', 'black', 'white'];
      const item = allowedItems.includes(d.item) ? d.item : 'oil';
      const channel = d.channel === 'external' ? 'external' : 'local';
      await conn.query(
        `INSERT INTO agg_dispatches
         (client_uuid, city, produce_name, item, channel, quantity, unit, destination, hub_name, vehicle_plate, dispatched_at, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE quantity = VALUES(quantity), destination = VALUES(destination), hub_name = VALUES(hub_name), vehicle_plate = VALUES(vehicle_plate),
           recorded_by = COALESCE(NULLIF(VALUES(recorded_by), ''), recorded_by)`,
        [
          d.client_uuid, d.city || '', d.produce_name || '', item, channel, quantity,
          d.unit || (item === 'oil' ? 'Litres' : 'kg'), d.destination || '', String(d.hub_name || '').trim(),
          String(d.vehicle_plate || '').trim().toUpperCase(),
          d.dispatched_at || new Date().toISOString().slice(0, 10), d.notes || '', recordedBy(d),
        ]
      );
      syncedUuids.push(d.client_uuid);
    }

    for (const survey of surveys) {
      if (!survey.client_uuid || !survey.farmer_code) continue;
      const answers = typeof survey.answers === 'string' ? survey.answers : JSON.stringify(survey.answers || {});
      await conn.query(
        `INSERT INTO surveys
         (client_uuid, farmer_code, city, survey_title, growth_stage, pest_pressure, answers, general_notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           survey_title = VALUES(survey_title),
           growth_stage = VALUES(growth_stage),
           pest_pressure = VALUES(pest_pressure),
           answers = VALUES(answers),
           general_notes = VALUES(general_notes)`,
        [
          survey.client_uuid,
          survey.farmer_code,
          survey.city || '',
          survey.survey_title || '',
          survey.growth_stage || '',
          survey.pest_pressure || '',
          answers,
          survey.general_notes || '',
        ]
      );
      syncedUuids.push(survey.client_uuid);
    }

    for (const contract of contracts) {
      if (contract.cluster_id && contract.signature_jpeg && contract.client_uuid) {
        await conn.query(
          `INSERT INTO cluster_contracts
           (client_uuid, cluster_id, company, cluster_name, leader_name, city, ward, officer_name, signed_at, signature_jpeg)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             client_uuid = VALUES(client_uuid),
             company = VALUES(company),
             cluster_name = VALUES(cluster_name),
             leader_name = VALUES(leader_name),
             city = VALUES(city),
             ward = VALUES(ward),
             officer_name = VALUES(officer_name),
             signed_at = VALUES(signed_at),
             signature_jpeg = VALUES(signature_jpeg)`,
          [
            contract.client_uuid,
            Number(contract.cluster_id),
            contract.company || '',
            contract.cluster_name || '',
            contract.leader_name || '',
            contract.city || '',
            contract.ward || '',
            contract.officer_name || '',
            contract.signed_at || new Date().toISOString(),
            contract.signature_jpeg,
          ]
        );
        syncedUuids.push(contract.client_uuid);
        continue;
      }
      if (!contract.client_uuid || !contract.farmer_code || !contract.signature_jpeg) continue;
      await conn.query(
        `INSERT INTO farmer_contracts
         (client_uuid, farmer_code, farmer_name, national_id, cell_number, province, city, ward, officer_name, signed_at, signature_jpeg, photo_jpeg)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           farmer_name = VALUES(farmer_name),
           national_id = VALUES(national_id),
           cell_number = VALUES(cell_number),
           province = VALUES(province),
           city = VALUES(city),
           ward = VALUES(ward),
           officer_name = VALUES(officer_name),
           signed_at = VALUES(signed_at),
           signature_jpeg = VALUES(signature_jpeg),
           photo_jpeg = VALUES(photo_jpeg)`,
        [
          contract.client_uuid,
          contract.farmer_code,
          contract.farmer_name || '',
          contract.national_id || '',
          contract.cell_number || '',
          contract.province || '',
          contract.city || '',
          contract.ward || '',
          contract.officer_name || '',
          contract.signed_at || new Date().toISOString(),
          contract.signature_jpeg,
          contract.photo_jpeg || null,
        ]
      );
      syncedUuids.push(contract.client_uuid);
    }

    await conn.commit();
    res.json({ success: true, syncedUuids });
  } catch (err) {
    await conn.rollback();
    console.error('Sync Error:', err);
    res.status(500).json({ success: false, error: err.message });
  } finally {
    conn.release();
  }
});

app.get('/api/admin/contracts/:uuid/pdf', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.*, f.first_name, f.surname
       FROM farmer_contracts c
       LEFT JOIN farmers f ON f.farmer_code = c.farmer_code
       WHERE c.client_uuid = ?
       LIMIT 1`,
      [req.params.uuid]
    );
    if (!rows.length) return res.status(404).json({ error: 'That contract was not found.' });
    const pdf = buildContractPdf(rows[0]);
    const code = String(rows[0].farmer_code || 'farmer').replace(/[^a-zA-Z0-9_-]/g, '');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Contract_${code}.pdf"`);
    res.send(pdf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/cluster-contracts/:uuid/pdf', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM cluster_contracts WHERE client_uuid = ? LIMIT 1',
      [req.params.uuid]
    );
    if (!rows.length) return res.status(404).json({ error: 'That cluster contract was not found.' });
    const contract = rows[0];
    const [members] = await pool.query(
      `SELECT m.farmer_code, f.first_name, f.surname
       FROM farmer_memberships m
       LEFT JOIN farmers f ON f.farmer_code = m.farmer_code
       WHERE m.cluster_id = ? OR (m.company = ? AND m.cluster_name = ? AND m.ward = ?)
       ORDER BY m.farmer_code`,
      [contract.cluster_id, contract.company, contract.cluster_name, contract.ward]
    );
    const pdf = buildClusterContractPdf(contract, members);
    const name = String(contract.cluster_name || 'cluster').replace(/[^a-zA-Z0-9_-]/g, '');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Cluster_contract_${name}.pdf"`);
    res.send(pdf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/cluster-contracts/:uuid/signature', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT signature_jpeg FROM cluster_contracts WHERE client_uuid = ? LIMIT 1',
      [req.params.uuid]
    );
    const jpeg = rows.length ? signatureBuffer(rows[0].signature_jpeg) : null;
    if (!jpeg) return res.status(404).json({ error: 'That contract has not been signed yet.' });
    res.setHeader('Content-Type', 'image/jpeg');
    res.send(jpeg);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/contracts/:uuid/photo', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT photo_jpeg FROM farmer_contracts WHERE client_uuid = ? LIMIT 1',
      [req.params.uuid]
    );
    const jpeg = rows.length ? signatureBuffer(rows[0].photo_jpeg) : null;
    if (!jpeg) return res.status(404).json({ error: 'That contract has no photo.' });
    res.setHeader('Content-Type', 'image/jpeg');
    res.send(jpeg);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/dashboard', async (req, res) => {
  const { city } = req.query;
  const hasCity = city && city !== 'ALL';

  try {
    const [farmerRows] = hasCity
      ? await pool.query('SELECT * FROM farmers WHERE city = ? ORDER BY created_at DESC', [city])
      : await pool.query('SELECT * FROM farmers ORDER BY created_at DESC');
    const farmers = await withMemberships(farmerRows);

    const [mappings] = await pool.query(
      `SELECT m.*, f.first_name, f.surname, f.ward, COALESCE(NULLIF(m.city,''), f.city) AS resolved_city
       FROM farm_mappings m
       LEFT JOIN farmers f ON m.farmer_code = f.farmer_code
       ${hasCity ? "WHERE COALESCE(NULLIF(m.city,''), f.city) = ?" : ''}
       ORDER BY m.created_at DESC`,
      hasCity ? [city] : []
    );

    const [purchases] = await pool.query(
      `SELECT p.*, f.first_name, f.surname, f.ward, COALESCE(NULLIF(p.city,''), f.city) AS resolved_city
       FROM purchases p
       LEFT JOIN farmers f ON p.farmer_code = f.farmer_code
       ${hasCity ? "WHERE COALESCE(NULLIF(p.city,''), f.city) = ?" : ''}
       ORDER BY p.created_at DESC`,
      hasCity ? [city] : []
    );

    const [bags] = await pool.query(
      `SELECT b.*, f.first_name, f.surname, f.ward, f.national_id, COALESCE(NULLIF(b.city,''), f.city) AS resolved_city
       FROM purchase_bags b
       LEFT JOIN farmers f ON b.farmer_code = f.farmer_code
       ${hasCity ? "WHERE COALESCE(NULLIF(b.city,''), f.city) = ?" : ''}
       ORDER BY b.created_at DESC`,
      hasCity ? [city] : []
    );

    const [inputSupplies] = await pool.query(
      `SELECT i.*, f.first_name, f.surname, f.ward, COALESCE(NULLIF(i.city,''), f.city) AS resolved_city
       FROM input_supplies i
       LEFT JOIN farmers f ON i.farmer_code = f.farmer_code
       ${hasCity ? "WHERE COALESCE(NULLIF(i.city,''), f.city) = ?" : ''}
       ORDER BY i.created_at DESC`,
      hasCity ? [city] : []
    );

    const [trainings] = await pool.query(
      `SELECT t.*, f.first_name, f.surname, f.ward, COALESCE(NULLIF(t.city,''), f.city) AS resolved_city
       FROM trainings t
       LEFT JOIN farmers f ON t.farmer_code = f.farmer_code
       ${hasCity ? "WHERE COALESCE(NULLIF(t.city,''), f.city) = ?" : ''}
       ORDER BY t.created_at DESC`,
      hasCity ? [city] : []
    );

    const [surveys] = await pool.query(
      `SELECT s.*, f.first_name, f.surname, f.ward, COALESCE(NULLIF(s.city,''), f.city) AS resolved_city
       FROM surveys s
       LEFT JOIN farmers f ON s.farmer_code = f.farmer_code
       ${hasCity ? "WHERE COALESCE(NULLIF(s.city,''), f.city) = ?" : ''}
       ORDER BY s.created_at DESC`,
      hasCity ? [city] : []
    );

    const [clusterContracts] = await pool.query(
      `SELECT id, client_uuid, cluster_id, company, cluster_name, leader_name, city, ward, officer_name, signed_at,
              (signature_jpeg IS NOT NULL AND signature_jpeg <> '') AS has_signature
       FROM cluster_contracts
       ${hasCity ? 'WHERE city = ?' : ''}
       ORDER BY signed_at DESC`,
      hasCity ? [city] : []
    );

    const [contracts] = await pool.query(
      `SELECT c.id, c.client_uuid, c.farmer_code, c.farmer_name, c.national_id, c.city, c.ward, c.province, c.officer_name, c.signed_at, c.created_at,
              (c.photo_jpeg IS NOT NULL AND c.photo_jpeg <> '') AS has_photo,
              f.first_name, f.surname
       FROM farmer_contracts c
       LEFT JOIN farmers f ON f.farmer_code = c.farmer_code
       ${hasCity ? 'WHERE c.city = ?' : ''}
       ORDER BY c.created_at DESC`,
      hasCity ? [city] : []
    );

    const [fieldActivities] = await pool.query(
      `SELECT a.*, f.first_name, f.surname, f.ward, COALESCE(NULLIF(a.city,''), f.city) AS resolved_city
       FROM field_activities a
       LEFT JOIN farmers f ON a.farmer_code = f.farmer_code
       ${hasCity ? "WHERE COALESCE(NULLIF(a.city,''), f.city) = ?" : ''}
       ORDER BY a.created_at DESC`,
      hasCity ? [city] : []
    );

    const [processing] = hasCity
      ? await pool.query('SELECT * FROM processing_batches WHERE city = ? ORDER BY updated_at DESC', [city])
      : await pool.query('SELECT * FROM processing_batches ORDER BY updated_at DESC');

    const [processingSteps] = hasCity
      ? await pool.query('SELECT * FROM processing_steps WHERE city = ? ORDER BY created_at DESC', [city])
      : await pool.query('SELECT * FROM processing_steps ORDER BY created_at DESC');

    const aggregation = await fetchAggregation(hasCity ? city : null);
    const buyerFloats = await fetchFloats(hasCity ? city : 'ALL');
    const [cities] = await pool.query('SELECT DISTINCT city FROM locations WHERE city IS NOT NULL AND city <> "" ORDER BY city');

    const totalWeightKg = purchases.reduce((sum, p) => sum + Number(p.weight_kg || 0), 0);
    const totalSpentUsd = purchases.reduce((sum, p) => sum + Number(p.total_payment || 0), 0);

    res.json({
      cities: cities.map((c) => c.city),
      analytics: {
        totalFarmers: farmers.length,
        totalMappings: mappings.length,
        totalPurchases: purchases.length,
        totalBags: bags.length,
        totalInputs: inputSupplies.length,
        totalWeightKg,
        totalSpentUsd,
        totalTrainings: trainings.length,
        totalBatches: processing.length,
      },
      farmers,
      mappings,
      purchases,
      bags,
      inputSupplies,
      trainings,
      fieldActivities,
      processing,
      processingSteps,
      buyerFloats,
      contracts,
      clusterContracts,
      surveys,
      ...aggregation,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const mobileDist = path.join(__dirname, '../mobile-app/dist');
const webDist = path.join(__dirname, '../admin-web/dist');

app.get('/app', (req, res, next) => {
  // Express matches '/app/' here too; only redirect the bare '/app'.
  if (req.originalUrl.split('?')[0] !== '/app') return next();
  res.redirect(302, '/app/');
});
app.use('/app', express.static(mobileDist));
app.use('/app', (req, res) => {
  res.sendFile(path.join(mobileDist, 'index.html'));
});

app.use('/', express.static(webDist));
app.use((req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/app') || req.path.startsWith('/download')) {
    return next();
  }
  res.sendFile(path.join(webDist, 'index.html'));
});

const PORT = process.env.PORT || 5000;
initDatabase()
  .then(() => {
    app.listen(PORT, () => console.log(`AgroSphere API running on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('Database init failed:', err);
  });