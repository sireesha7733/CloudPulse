import "dotenv/config";
import mongoose from "mongoose";
import { createApp } from "./app.js";
import { connectDatabase } from "./config/database.js";
try {
  await connectDatabase();
  const port = process.env.PORT || 5000;
  const server = createApp().listen(port, () =>
    console.log(`CloudPulse API ready at http://localhost:${port}`),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () =>
      server.close(async () => {
        await mongoose.disconnect();
        process.exit(0);
      }),
    );
} catch (error) {
  console.error("Startup failed:", error.message);
  process.exit(1);
}
