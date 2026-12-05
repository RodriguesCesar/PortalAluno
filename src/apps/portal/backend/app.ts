import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { ZodError } from "zod";
import { DomainError } from "../../../Contexts/Shared/DomainError";
import { logger } from "../../../Contexts/Shared/Logger";
import { AlunosController } from "./controllers/alunosController";
import { ProfessoresController } from "./controllers/professoresController";
import { AuthController } from "./controllers/authController";
import { buildRoutes } from "./routes";
import { BoletimQueryService } from "../../../Contexts/Boletim/application/queries/BoletimQueries";
import { RegistrarNotaCommandHandler } from "../../../Contexts/Boletim/application/commands/RegistrarNotaCommands";
import { VinculoDocenteQueryService } from "../../../Contexts/VinculoDocente/application/VinculoDocenteService";
import { LoginCommandHandler } from "../../../Contexts/IdentidadeAcesso/application/LoginCommandHandler";
import { AuthSessionService } from "../../../Contexts/IdentidadeAcesso/application/AuthSessionService";
import { requestIdMiddleware, requestLoggingMiddleware } from "./middleware/observabilityMiddleware";

type ReadinessStatus = {
  ready: boolean;
  checks: {
    mongo: boolean;
    rabbitmq: boolean;
  };
};

interface AppDeps {
  boletimQueries: BoletimQueryService;
  vinculoQueries: VinculoDocenteQueryService;
  registrarNotaHandler: RegistrarNotaCommandHandler;
  loginHandler: LoginCommandHandler;
  authSessionService: AuthSessionService;
  jwtSecret: string;
  frontendOrigin: string;
  readinessCheck?: () => Promise<ReadinessStatus>;
}

function buildApp(deps: AppDeps): express.Application {
  const app = express();

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Muitas tentativas de login. Tente novamente em alguns minutos." }
  });

  app.use(requestIdMiddleware);
  app.use(requestLoggingMiddleware);
  app.use(helmet());
  app.use(cors({ origin: deps.frontendOrigin, credentials: true }));

  const alunosController = new AlunosController(deps.boletimQueries);
  const professoresController = new ProfessoresController(
    deps.registrarNotaHandler,
    deps.boletimQueries,
    deps.vinculoQueries
  );
  const authController = new AuthController(deps.loginHandler, deps.authSessionService);

  app.use(express.json());
  app.use("/auth/login", loginLimiter);

  app.get("/health/live", (_, response) => {
    response.status(200).json({ ok: true, status: "live" });
  });

  app.get("/health/ready", async (request, response) => {
    try {
      if (!deps.readinessCheck) {
        response.status(200).json({
          ok: true,
          status: "ready",
          checks: { mongo: true, rabbitmq: true }
        });
        return;
      }

      const status = await deps.readinessCheck();
      if (!status.ready) {
        response.status(503).json({ ok: false, status: "not-ready", checks: status.checks });
        return;
      }

      response.status(200).json({ ok: true, status: "ready", checks: status.checks });
    } catch (error) {
      logger.error("Falha ao verificar readiness", {
        requestId: request.requestId,
        error
      });

      response.status(503).json({ ok: false, status: "not-ready", checks: { mongo: false, rabbitmq: false } });
    }
  });

  app.use(buildRoutes(alunosController, professoresController, authController, deps.jwtSecret));

  app.use((error: unknown, request: express.Request, response: express.Response, _: express.NextFunction) => {
    if (error instanceof DomainError) {
      logger.warn("Domain error", {
        requestId: request.requestId,
        path: request.originalUrl,
        method: request.method,
        message: error.message
      });

      response.status(400).json({ message: error.message, requestId: request.requestId });
      return;
    }

    if (error instanceof ZodError) {
      const firstIssue = error.issues[0];

      logger.warn("Validation error", {
        requestId: request.requestId,
        path: request.originalUrl,
        method: request.method,
        issue: firstIssue?.message ?? "Requisição inválida."
      });

      response.status(400).json({
        message: firstIssue?.message ?? "Requisição inválida.",
        requestId: request.requestId
      });
      return;
    }

    logger.error("Unhandled application error", {
      requestId: request.requestId,
      path: request.originalUrl,
      method: request.method,
      error
    });

    response.status(500).json({ message: "Erro inesperado", requestId: request.requestId });
  });

  return app;
}

// Cria app conectado ao MongoDB e RabbitMQ (produção)
export async function createProductionApp(): Promise<{ app: express.Application; shutdown: () => Promise<void> }> {
  const { buildProductionContainer } = await import("./dependency-injection/productionContainer");
  const container = await buildProductionContainer();
  return { app: buildApp(container), shutdown: container.shutdown };
}
