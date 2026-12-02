import mongoose from 'mongoose'
import { config } from './config.js'

export async function connectDatabase() {
  if (!config.mongoUri) {
    throw new Error('MONGODB_URI is not configured')
  }
  mongoose.set('strictQuery', true)
  await mongoose.connect(config.mongoUri, {
    serverSelectionTimeoutMS: 8000,
  })
  return mongoose.connection
}
