import mongoose from 'mongoose';

export async function withMongoClient(uri, use) {
  const client = new mongoose.mongo.MongoClient(uri, {
    serverSelectionTimeoutMS: 8000, connectTimeoutMS: 5000, socketTimeoutMS: 8000,
  });
  try {
    await client.connect();
    return await use(client);
  } finally {
    await client.close().catch(() => {});
  }
}
