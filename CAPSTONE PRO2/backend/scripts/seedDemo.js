import bcrypt from 'bcryptjs'
import { connectDatabase } from '../src/db.js'
import { Product, ProductPassport, Scan, User } from '../src/models.js'

const DEMO_SET = 'classroom-v1'
const DEMO_EMAIL = process.env.DEMO_USER_EMAIL || 'teacher-demo@packpramaan.test'
const DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD || 'DemoPackPramaan123!'

const items = [
  ['Demo Chickpea Flour', 'Pantry', '500 g', 85, ['Chickpea flour'], []],
  ['Demo Red Lentils', 'Pulses', '1 kg', 142, ['Red lentils'], []],
  ['Demo Oat Drink', 'Beverage', '1 L', 165, ['Oats', 'Water'], ['Oats']],
  ['Demo Mango Spread', 'Spreads', '250 g', 119, ['Mango pulp', 'Sugar'], []],
  ['Demo Roasted Peanuts', 'Snacks', '200 g', 98, ['Peanuts', 'Salt'], ['Peanuts']],
  ['Demo Brown Rice', 'Grains', '1 kg', 128, ['Brown rice'], []],
  ['Demo Cocoa Bites', 'Snacks', '120 g', 110, ['Cocoa', 'Dates', 'Soy lecithin'], ['Soy']],
  ['Demo Coconut Milk', 'Beverage', '400 ml', 92, ['Coconut extract', 'Water'], ['Coconut']],
  ['Demo Tomato Relish', 'Condiments', '300 g', 105, ['Tomato', 'Vinegar', 'Spices'], []],
  ['Demo Millet Crackers', 'Snacks', '150 g', 75, ['Millet flour', 'Oil', 'Salt'], []],
  ['Demo Sunflower Oil', 'Cooking oil', '1 L', 179, ['Sunflower oil'], []],
  ['Demo Plain Yogurt', 'Dairy', '400 g', 68, ['Milk', 'Culture'], ['Milk']],
  ['Demo Green Peas', 'Frozen foods', '500 g', 88, ['Green peas'], []],
  ['Demo Date Syrup', 'Sweeteners', '250 ml', 155, ['Date extract'], []],
  ['Demo Sesame Paste', 'Spreads', '200 g', 145, ['Sesame seeds'], ['Sesame']],
  ['Demo Vegetable Soup', 'Ready meals', '300 g', 82, ['Vegetables', 'Water', 'Herbs'], []],
  ['Demo Apple Juice', 'Beverage', '1 L', 135, ['Apple juice'], []],
  ['Demo Buckwheat Noodles', 'Grains', '250 g', 125, ['Buckwheat flour', 'Water'], []],
  ['Demo Cheese Biscuits', 'Snacks', '180 g', 115, ['Wheat flour', 'Cheese', 'Butter'], ['Wheat', 'Milk']],
  ['Demo Spiced Tea', 'Beverage', '100 g', 90, ['Tea', 'Spices'], []],
]

async function seed() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Demo seeding is disabled when NODE_ENV=production')
  }

  await connectDatabase()
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12)
  const user = await User.findOneAndUpdate(
    { email: DEMO_EMAIL.toLowerCase() },
    { $set: { name: 'Classroom Demo User', email: DEMO_EMAIL.toLowerCase(), passwordHash, role: 'consumer' } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  )

  await ProductPassport.deleteMany({ 'snapshot.demoSet': DEMO_SET })
  await Scan.deleteMany({ demoSet: DEMO_SET })
  await Product.deleteMany({ demoSet: DEMO_SET })

  const products = await Product.insertMany(items.map(([name, category, packSize, mrp, ingredients, allergens], index) => {
    const serial = String(index + 1).padStart(2, '0')
    return {
      name,
      brand: `Sample Brand ${serial}`,
      category,
      manufacturer: `Example Foods ${serial} (fictional demo entity)`,
      barcode: `DEMO-${serial}`,
      passportCode: `PP-DEMO-${serial}`,
      ownerId: user._id,
      demoSet: DEMO_SET,
      demoIndex: index + 1,
      fields: {
        packSize,
        mrp: `INR ${mrp} (synthetic sample)`,
        country: 'Demo data',
        fssai: 'Not supplied — demo only',
        mfg: 'Not supplied — demo only',
        expiry: 'Not supplied — demo only',
      },
      ingredients,
      allergens,
      nutrition: {
        basis: 'synthetic example per 100 g; not measured',
        energy: 280 + ((index * 29) % 420),
        protein: Number((3 + ((index * 7.3) % 25)).toFixed(1)),
        carbs: Number((20 + ((index * 11) % 65)).toFixed(1)),
        sugar: Number((1 + ((index * 3.1) % 28)).toFixed(1)),
        fat: Number((2 + ((index * 5.7) % 35)).toFixed(1)),
        satFat: Number((0.5 + ((index * 1.3) % 18)).toFixed(1)),
        fibre: Number((1 + ((index * 2.7) % 14)).toFixed(1)),
        sodium: 25 + ((index * 91) % 1200),
      },
    }
  }))

  const scans = await Scan.insertMany(products.map((product) => ({
    userId: user._id,
    productId: product._id,
    status: 'sample',
    demoSet: DEMO_SET,
    demoNote: 'Synthetic classroom record. No image was scanned, no OCR was run, and no compliance decision was made.',
    images: [],
    extractedFields: [],
    findings: [],
    summary: { pass: 0, review: 0, fail: 0 },
  })))

  await ProductPassport.insertMany(products.map((product, index) => ({
    code: product.passportCode,
    productId: product._id,
    scanId: scans[index]._id,
    publicStatus: 'active',
    snapshot: { demoSet: DEMO_SET, notice: 'Synthetic classroom sample. Not verified product information.' },
  })))

  console.log(JSON.stringify({
    seededProducts: products.length,
    seededScans: scans.length,
    demoEmail: DEMO_EMAIL,
    demoPassword: DEMO_PASSWORD,
    notice: 'Synthetic data only; no OCR or compliance assessments were performed.',
  }))
  process.exitCode = 0
  const mongoose = await import('mongoose')
  await mongoose.default.disconnect()
}

seed().catch(async (error) => {
  console.error(JSON.stringify({ error: error.message }))
  const mongoose = await import('mongoose')
  await mongoose.default.disconnect().catch(() => {})
  process.exitCode = 1
})
