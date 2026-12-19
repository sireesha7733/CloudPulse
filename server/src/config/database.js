import mongoose from "mongoose";
export async function connectDatabase() {
  if (!process.env.MONGODB_URI)
    throw new Error("Set MONGODB_URI in server/.env.");
  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 8000,
  });
}
