import { createApp } from "./app";
import { config } from "./config";
import { seedReports } from "./seed";
import { jobQueueService } from "./services/jobQueueService";
import { authService } from "./services/authService";
import { logger } from "./utils/logger";

seedReports();
jobQueueService.start();

const app = createApp();
const tokens = authService.getDemoTokens();

app.listen(config.port, () => {
  logger.info("Server started", {
    port: config.port
  });
  logger.info("Demo tokens", tokens);
});
