export function toDemoProduct(product) {
  const fields = product.fields || {}
  return {
    id: product._id,
    name: product.name,
    brand: product.brand || 'Sample brand',
    category: product.category || 'Demo',
    packSize: fields.packSize || 'Not supplied',
    mrp: fields.mrp || 'Not supplied',
    mfg: fields.mfg || 'Not supplied',
    expiry: fields.expiry || 'Not supplied',
    manufacturer: product.manufacturer || 'Not supplied',
    fssai: fields.fssai || 'Not supplied',
    customerCare: fields.customerCare || 'Not supplied',
    country: fields.country || 'Not supplied',
    barcode: product.barcode || 'Not supplied',
    ingredients: product.ingredients || [],
    allergens: product.allergens || [],
    nutrition: product.nutrition || {},
    passportId: product.passportCode,
    status: 'sample',
    foodFit: null,
    isDemo: true,
  }
}

export function toDemoScan(scan) {
  return {
    id: scan._id,
    productId: scan.productId?._id,
    product: scan.productId ? toDemoProduct(scan.productId) : null,
    createdAt: scan.createdAt,
    actor: 'Classroom demo',
    role: 'sample',
    images: scan.images || [],
    summary: scan.demoNote || 'Synthetic record — no scan or assessment performed.',
    status: 'sample',
  }
}
