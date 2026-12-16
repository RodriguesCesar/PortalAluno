import dotenv from "dotenv";
dotenv.config();
import { logger } from "../../../Contexts/Shared/Logger";
import { createProductionApp } from "./app";

const PORT = Number(process.env.PORT ?? 3000);

async function main() {
  const { app, shutdown } = await createProductionApp();

  const server = app.listen(PORT, () => {
    logger.info("Servidor iniciado", { port: PORT });
  });

  const stop = async () => {
    server.close();
    await shutdown();
    logger.info("Servidor encerrado.");
    process.exit(0);
  };

  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}

main().catch((error) => {
  logger.error("Falha ao inicializar servidor", { error });
  process.exit(1);
});
