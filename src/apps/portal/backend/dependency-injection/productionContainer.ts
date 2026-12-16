import dotenv from "dotenv";
dotenv.config();

import { BoletimQueryService } from "../../../../Contexts/Boletim/application/queries/BoletimQueries";
import { RegistrarNotaCommandHandler } from "../../../../Contexts/Boletim/application/commands/RegistrarNotaCommands";
import { MongoBoletimDisciplinaRepository } from "../../../../Contexts/Boletim/infrastructure/MongoBoletimDisciplinaRepository";
import { MongoMatriculasRepository } from "../../../../Contexts/Matriculas/infrastructure/MongoMatriculasRepository";
import { MongoVinculoDocenteRepository } from "../../../../Contexts/VinculoDocente/infrastructure/MongoVinculoDocenteRepository";
import { VinculoDocenteQueryService } from "../../../../Contexts/VinculoDocente/application/VinculoDocenteService";
import { RabbitMqEventBus } from "../../../../Contexts/Shared/RabbitMqEventBus";
import { connectMongo, disconnectMongo } from "../../../../Contexts/Shared/MongoConnection";
import { ensureIndexes } from "../../../../Contexts/Shared/MongoIndexes";
import { MongoUsuariosRepository } from "../../../../Contexts/IdentidadeAcesso/infrastructure/MongoUsuariosRepository";
import { LoginCommandHandler } from "../../../../Contexts/IdentidadeAcesso/application/LoginCommandHandler";
import { MongoCatalogoRepository } from "../../../../Contexts/CatalogoAcademico/infrastructure/MongoCatalogoRepository";
import { MongoAlunosRepository } from "../../../../Contexts/Alunos/infrastructure/MongoAlunosRepository";
import { MongoRefreshTokensRepository } from "../../../../Contexts/IdentidadeAcesso/infrastructure/MongoRefreshTokensRepository";
import { AuthSessionService } from "../../../../Contexts/IdentidadeAcesso/application/AuthSessionService";
import { logger } from "../../../../Contexts/Shared/Logger";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variável de ambiente obrigatória não definida: ${name}`);
  return value;
}

function parsePositiveIntFromEnv(name: string, defaultValue: number): number {
  const raw = process.env[name];
  if (!raw) return defaultValue;

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    throw new Error(`Variável de ambiente inválida: ${name}. Use inteiro positivo.`);
  }

  return parsed;
}

export async function buildProductionContainer() {
  const mongoUri = requireEnv("MONGODB_URI");
  const rabbitUrl = requireEnv("RABBITMQ_URL");
  const exchange = requireEnv("RABBITMQ_EXCHANGE");
  const jwtSecret = requireEnv("JWT_SECRET");
  const refreshJwtSecret = process.env["JWT_REFRESH_SECRET"] ?? `${jwtSecret}:refresh`;
  const frontendOrigin = process.env["FRONTEND_ORIGIN"] ?? "http://localhost:8032";

  const maxConnectRetries = parsePositiveIntFromEnv("RABBITMQ_CONNECT_MAX_RETRIES", 5);
  const initialRetryDelayMs = parsePositiveIntFromEnv("RABBITMQ_CONNECT_INITIAL_DELAY_MS", 500);
  const maxRetryDelayMs = parsePositiveIntFromEnv("RABBITMQ_CONNECT_MAX_DELAY_MS", 5000);

  const [dbName] = mongoUri.split("/").reverse();

  const db = await connectMongo(mongoUri, dbName);
  await ensureIndexes(db);

  const eventBus = new RabbitMqEventBus(rabbitUrl, exchange, {
    maxConnectRetries,
    initialRetryDelayMs,
    maxRetryDelayMs
  });
  await eventBus.connect();

  logger.info("Dependências conectadas", {
    mongoDatabase: dbName,
    rabbitExchange: exchange,
    rabbitRetry: { maxConnectRetries, initialRetryDelayMs, maxRetryDelayMs }
  });

  const boletimRepository = new MongoBoletimDisciplinaRepository(db);
  const matriculasRepository = new MongoMatriculasRepository(db);
  const vinculoDocenteRepository = new MongoVinculoDocenteRepository(db);
  const usuariosRepository = new MongoUsuariosRepository(db);
  const refreshTokensRepository = new MongoRefreshTokensRepository(db);
  const catalogoRepository = new MongoCatalogoRepository(db);
  const alunosRepository = new MongoAlunosRepository(db);

  const registrarNotaHandler = new RegistrarNotaCommandHandler(
    boletimRepository,
    matriculasRepository,
    vinculoDocenteRepository,
    eventBus
  );

  const boletimQueries = new BoletimQueryService(boletimRepository, matriculasRepository, catalogoRepository);
  const vinculoQueries = new VinculoDocenteQueryService(
    vinculoDocenteRepository,
    matriculasRepository,
    catalogoRepository,
    boletimRepository,
    alunosRepository
  );
  const loginHandler = new LoginCommandHandler(usuariosRepository, jwtSecret);
  const authSessionService = new AuthSessionService(refreshTokensRepository, jwtSecret, refreshJwtSecret);

  const readinessCheck = async () => {
    const checks = {
      mongo: false,
      rabbitmq: false
    };

    try {
      await db.command({ ping: 1 });
      checks.mongo = true;
    } catch {
      checks.mongo = false;
    }

    checks.rabbitmq = await eventBus.isHealthy();

    return {
      ready: checks.mongo && checks.rabbitmq,
      checks
    };
  };

  const shutdown = async () => {
    await eventBus.disconnect();
    await disconnectMongo();
  };

  return {
    boletimQueries,
    vinculoQueries,
    registrarNotaHandler,
    loginHandler,
    authSessionService,
    jwtSecret,
    frontendOrigin,
    readinessCheck,
    shutdown
  };
}
