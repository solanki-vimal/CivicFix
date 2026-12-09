/*
 * Seed an empty development database with Jamnagar demo departments,
 * categories, and one initial super admin. This script never drops data.
 *
 * Required environment:
 *   CIVICFIX_SEED_DATABASE=civicfix
 *   CIVICFIX_ADMIN_PASSWORD=<initial password>
 *
 * Optional:
 *   CIVICFIX_ADMIN_EMAIL=system.admin@civicfix.invalid
 */

const path = require('node:path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const User = require('../models/User');
const Department = require('../models/Department');
const Category = require('../models/Category');

const DATABASE_NAME = 'civicfix';
const ADMIN_EMAIL = (process.env.CIVICFIX_ADMIN_EMAIL || 'system.admin@civicfix.invalid').trim().toLowerCase();
const ADMIN_PASSWORD = process.env.CIVICFIX_ADMIN_PASSWORD;

const departments = [
  {
    name: 'Civil Department',
    description: 'Roads, footpaths, public infrastructure and day-to-day civil maintenance.',
    categories: [
      { name: 'Damaged road or pothole', icon: '🛣️', color: '#B45309' },
      { name: 'Damaged footpath', icon: '🚶', color: '#D97706' },
      { name: 'Damaged public infrastructure', icon: '🏗️', color: '#92400E' },
    ],
  },
  {
    name: 'Water Works',
    description: 'Municipal water supply and related public water service concerns.',
    categories: [
      { name: 'Water leakage', icon: '💧', color: '#0284C7' },
      { name: 'No or low water supply', icon: '🚰', color: '#0369A1' },
      { name: 'Water quality concern', icon: '🫗', color: '#0E7490' },
    ],
  },
  {
    name: 'Under Ground Drainage',
    description: 'Underground drainage network, sewer maintenance and drainage overflow.',
    categories: [
      { name: 'Blocked drainage', icon: '🕳️', color: '#7C3AED' },
      { name: 'Overflowing manhole', icon: '⚠️', color: '#6D28D9' },
      { name: 'Waterlogging', icon: '🌧️', color: '#4F46E5' },
    ],
  },
  {
    name: 'Solid Waste Management',
    description: 'Waste collection, street cleaning and removal of dumped garbage.',
    categories: [
      { name: 'Garbage not collected', icon: '🗑️', color: '#16A34A' },
      { name: 'Illegal dumping', icon: '♻️', color: '#15803D' },
      { name: 'Street cleaning needed', icon: '🧹', color: '#65A30D' },
    ],
  },
  {
    name: 'Light Department',
    description: 'Street lighting on public roads and spaces.',
    categories: [
      { name: 'Street light not working', icon: '💡', color: '#CA8A04' },
      { name: 'Damaged street light', icon: '🔦', color: '#A16207' },
    ],
  },
  {
    name: 'Health Department',
    description: 'Municipal public health and prevention of vector-borne disease risks.',
    categories: [
      { name: 'Mosquito breeding concern', icon: '🦟', color: '#DC2626' },
      { name: 'Public health concern', icon: '🏥', color: '#B91C1C' },
    ],
  },
];

const main = async () => {
  if (process.env.CIVICFIX_SEED_DATABASE !== DATABASE_NAME) {
    throw new Error(`Set CIVICFIX_SEED_DATABASE=${DATABASE_NAME} to confirm the target database.`);
  }
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed while NODE_ENV=production.');
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required.');
  if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) {
    throw new Error('CIVICFIX_ADMIN_PASSWORD must be set and contain at least 12 characters.');
  }
  if (!/^\S+@\S+\.invalid$/i.test(ADMIN_EMAIL)) {
    throw new Error('CIVICFIX_ADMIN_EMAIL must use the reserved .invalid domain.');
  }

  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db;
  if (db.databaseName !== DATABASE_NAME) {
    throw new Error(`Refusing to seed database "${db.databaseName}"; expected "${DATABASE_NAME}".`);
  }

  const existingCollections = await db.listCollections({}, { nameOnly: true }).toArray();
  const nonEmptyCollections = [];
  for (const collection of existingCollections) {
    if (await db.collection(collection.name).countDocuments({})) nonEmptyCollections.push(collection.name);
  }
  if (nonEmptyCollections.length) {
    throw new Error(`Database must be empty before seeding. Non-empty collections: ${nonEmptyCollections.join(', ')}`);
  }

  const models = [User, Department, Category];
  await Promise.all(models.map((model) => model.createCollection()));
  await Promise.all(models.map((model) => model.createIndexes()));

  const admin = await User.create({
    name: 'System Admin',
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    role: 'super_admin',
    isActive: true,
  });

  let categoryCount = 0;
  for (const definition of departments) {
    const { categories, ...departmentFields } = definition;
    const department = await Department.create({ ...departmentFields, createdBy: admin._id });
    await Category.insertMany(categories.map((category) => ({
      ...category,
      department: department._id,
      createdBy: admin._id,
    })));
    categoryCount += categories.length;
  }

  console.log(`Seeded database: ${db.databaseName}`);
  console.log(`Created ${departments.length} Jamnagar departments and ${categoryCount} linked categories.`);
  console.log(`Created active super admin: System Admin (${ADMIN_EMAIL}).`);
};

main()
  .catch((error) => {
    console.error(`Jamnagar seed failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
