import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'

const timestamps = { timestamps: true }

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['consumer', 'manufacturer', 'admin'], default: 'consumer' },
}, timestamps)

userSchema.methods.verifyPassword = function verifyPassword(password) {
  return bcrypt.compare(password, this.passwordHash)
}

const extractedFieldSchema = new mongoose.Schema({
  field: { type: String, required: true },
  value: mongoose.Schema.Types.Mixed,
  unit: String,
  confidence: { type: Number, min: 0, max: 1 },
  evidence: {
    imageId: mongoose.Schema.Types.ObjectId,
    view: String,
    text: String,
    region: { x: Number, y: Number, w: Number, h: Number },
  },
}, { _id: true, timestamps: true })

const findingSchema = new mongoose.Schema({
  field: { type: String, required: true },
  status: { type: String, enum: ['pass', 'review', 'fail'], required: true },
  ruleId: { type: String, required: true },
  ruleVersion: String,
  value: mongoose.Schema.Types.Mixed,
  reason: { type: String, required: true },
  confidence: { type: Number, min: 0, max: 1 },
  evidence: extractedFieldSchema.obj.evidence,
}, timestamps)

const imageSchema = new mongoose.Schema({
  view: { type: String, enum: ['front', 'back', 'nutrition', 'side', 'other'], required: true },
  originalName: String,
  mimeType: String,
  size: Number,
  storedPath: String,
  ocr: {
    text: String,
    confidence: Number,
  },
}, timestamps)

const productNutritionSchema = new mongoose.Schema({
  energy: { type: Number, min: 0 },
  protein: { type: Number, min: 0 },
  carbohydrates: { type: Number, min: 0 },
  totalSugar: { type: Number, min: 0 },
  addedSugar: { type: Number, min: 0 },
  totalFat: { type: Number, min: 0 },
  saturatedFat: { type: Number, min: 0 },
  transFat: { type: Number, min: 0 },
  sodium: { type: Number, min: 0 },
  fibre: { type: Number, min: 0 },
  basis: String,
  declaredBasis: String,
  values: [mongoose.Schema.Types.Mixed],
}, { _id: false, strict: false })

const scanSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
  status: { type: String, enum: ['queued', 'processing', 'completed', 'failed', 'sample'], default: 'queued', index: true },
  demoSet: { type: String, index: true },
  demoNote: String,
  ocrConfidence: { type: Number, min: 0, max: 1 },
  ocrAvailable: Boolean,
  extractedProduct: mongoose.Schema.Types.Mixed,
  decodedBarcode: mongoose.Schema.Types.Mixed,
  barcodeLookup: mongoose.Schema.Types.Mixed,
  processingWarnings: [String],
  images: [imageSchema],
  extractedFields: [extractedFieldSchema],
  findings: [findingSchema],
  summary: { pass: { type: Number, default: 0 }, review: { type: Number, default: 0 }, fail: { type: Number, default: 0 } },
  error: String,
}, timestamps)

scanSchema.index({ userId: 1, createdAt: -1 })

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  productName: { type: String, trim: true },
  brand: String,
  category: String,
  subCategory: String,
  description: String,
  packSize: String,
  unit: String,
  mrp: Number,
  barcode: { type: String, index: true },
  sku: { type: String, trim: true, index: true },
  manufacturer: String,
  countryOfOrigin: String,
  manufacturingDate: String,
  expiryDate: String,
  fields: { type: mongoose.Schema.Types.Mixed, default: {} },
  demoSet: { type: String, index: true },
  demoIndex: Number,
  passportCode: { type: String, unique: true, sparse: true },
  barcodeInfo: mongoose.Schema.Types.Mixed,
  extractionSource: String,
  nutrition: { type: productNutritionSchema, default: null },
  ingredients: [String],
  additives: [String],
  allergens: [String],
  nutritionBasis: String,
  fssaiLicenseNumber: String,
  fssaiVerificationStatus: {
    type: String,
    enum: ['not_checked', 'verified', 'unverified', 'failed'],
    default: 'not_checked',
  },
  packagingImages: {
    front: String,
    back: String,
    ingredients: String,
    nutrition: String,
    barcode: String,
  },
  source: String,
  sourceUrl: String,
  sourceLicense: String,
  fieldEvidence: [{
    field: { type: String, required: true },
    value: mongoose.Schema.Types.Mixed,
    source: String,
    sourceUrl: String,
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    capturedAt: Date,
    evidence: String,
  }],
  verificationStatus: {
    type: String,
    enum: ['pending', 'verified', 'unverified', 'rejected'],
    default: 'unverified',
    index: true,
  },
  missingFields: [String],
  lastVerifiedAt: Date,
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
}, timestamps)
productSchema.index({ barcode: 1, sku: 1 })

const verificationSubmissionSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', index: true },
  scanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Scan' },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  evidence: mongoose.Schema.Types.Mixed,
  reviewNote: String,
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: Date,
}, timestamps)
verificationSubmissionSchema.index({ status: 1, createdAt: -1 })

const datasetImportSchema = new mongoose.Schema({
  source: { type: String, required: true },
  sourceUrl: String,
  importedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  received: { type: Number, default: 0 },
  inserted: { type: Number, default: 0 },
  skipped: { type: Number, default: 0 },
  rowErrors: [{ row: Number, reason: String }],
}, timestamps)
datasetImportSchema.index({ createdAt: -1 })

const ruleSchema = new mongoose.Schema({
  ruleId: { type: String, required: true },
  version: { type: String, required: true },
  domain: { type: String, enum: ['Legal Metrology', 'FSSAI', 'Other'], required: true },
  title: { type: String, required: true },
  source: { type: String, required: true },
  sourceUrl: String,
  effectiveFrom: Date,
  effectiveTo: Date,
  active: { type: Boolean, default: true },
  engine: { type: mongoose.Schema.Types.Mixed, required: true },
}, timestamps)
ruleSchema.index({ ruleId: 1, version: 1 }, { unique: true })

const passportSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  scanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Scan', required: true },
  publicStatus: { type: String, enum: ['active', 'superseded', 'revoked'], default: 'active' },
  qrPayload: String,
  snapshot: mongoose.Schema.Types.Mixed,
}, timestamps)

const preferenceSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  goals: [String],
  avoid: [String],
  vegetarian: { type: Boolean, default: false },
  allergens: [String],
  medicalDisclaimerAccepted: { type: Boolean, default: false },
}, timestamps)

const reportSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  scanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Scan', required: true },
  format: { type: String, enum: ['pdf'], default: 'pdf' },
  status: { type: String, enum: ['generated', 'failed'], default: 'generated' },
  storedPath: String,
}, timestamps)

const documentSchema = new mongoose.Schema({
  title: { type: String, required: true },
  authority: { type: String, required: true },
  sourceUrl: { type: String, required: true },
  sourceType: { type: String, enum: ['official_pdf', 'official_web'], required: true },
  publicationDate: Date,
  effectiveDate: Date,
  sha256: String,
  chunks: [{ text: String, embedding: [Number], metadata: mongoose.Schema.Types.Mixed }],
  active: { type: Boolean, default: true },
}, timestamps)

const auditSchema = new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  action: { type: String, required: true },
  targetType: String,
  targetId: String,
  metadata: mongoose.Schema.Types.Mixed,
  ip: String,
  userAgent: String,
}, timestamps)
auditSchema.index({ createdAt: -1 })

export const User = mongoose.model('User', userSchema)
export const Product = mongoose.model('Product', productSchema)
export const VerificationSubmission = mongoose.model('VerificationSubmission', verificationSubmissionSchema)
export const DatasetImport = mongoose.model('DatasetImport', datasetImportSchema)
export const Scan = mongoose.model('Scan', scanSchema)
export const ComplianceRule = mongoose.model('ComplianceRule', ruleSchema)
export const ProductPassport = mongoose.model('ProductPassport', passportSchema)
export const FoodPreference = mongoose.model('FoodPreference', preferenceSchema)
export const Report = mongoose.model('Report', reportSchema)
export const RegulatoryDocument = mongoose.model('RegulatoryDocument', documentSchema)
export const AuditLog = mongoose.model('AuditLog', auditSchema)
