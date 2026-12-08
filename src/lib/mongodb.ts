import { Db, MongoClient } from "mongodb";

declare global {
  // eslint-disable-next-line no-var
  var __compclaimMongoClientPromise: Promise<MongoClient> | undefined;
}

function getMongoUri(): string {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error(
      "MONGODB_URI is not set. Please configure your MongoDB Atlas connection string in .env."
    );
  }
  if (
    uri.includes("<username>") ||
    uri.includes("<password>") ||
    uri.includes("<cluster-url>")
  ) {
    throw new Error(
      "MONGODB_URI in .env still contains placeholder values (<username>, <password>, or <cluster-url>). Please replace them with your MongoDB Atlas credentials."
    );
  }
  return uri;
}

export function getMongoDbName(): string {
  return process.env.MONGODB_DB_NAME?.trim() || "compclaim";
}

export async function getMongoClient(): Promise<MongoClient> {
  const uri = getMongoUri();
  if (!globalThis.__compclaimMongoClientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      autoSelectFamily: false,
      family: 4,
    });
    globalThis.__compclaimMongoClientPromise = client.connect().catch((err) => {
      globalThis.__compclaimMongoClientPromise = undefined;
      throw err;
    });
  }
  return globalThis.__compclaimMongoClientPromise;
}

export async function getMongoDb(): Promise<Db> {
  const client = await getMongoClient();
  return client.db(getMongoDbName());
}
