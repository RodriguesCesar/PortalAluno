import amqplib, { Channel, ChannelModel } from "amqplib";
import { IDomainEvent, IEventBus } from "./IEventBus";
import { logger } from "./Logger";

export type RabbitMqEventBusOptions = {
  maxConnectRetries?: number;
  initialRetryDelayMs?: number;
  maxRetryDelayMs?: number;
};

const DEFAULT_MAX_CONNECT_RETRIES = 5;
const DEFAULT_INITIAL_RETRY_DELAY_MS = 500;
const DEFAULT_MAX_RETRY_DELAY_MS = 5_000;

export class RabbitMqEventBus implements IEventBus {
  private model: ChannelModel | null = null;
  private channel: Channel | null = null;
  private readonly maxConnectRetries: number;
  private readonly initialRetryDelayMs: number;
  private readonly maxRetryDelayMs: number;

  constructor(
    private readonly url: string,
    private readonly exchange: string,
    options: RabbitMqEventBusOptions = {}
  ) {
    this.maxConnectRetries = options.maxConnectRetries ?? DEFAULT_MAX_CONNECT_RETRIES;
    this.initialRetryDelayMs = options.initialRetryDelayMs ?? DEFAULT_INITIAL_RETRY_DELAY_MS;
    this.maxRetryDelayMs = options.maxRetryDelayMs ?? DEFAULT_MAX_RETRY_DELAY_MS;
  }

  async connect(): Promise<void> {
    await this.ensureConnected();
  }

  async disconnect(): Promise<void> {
    const channel = this.channel;
    const model = this.model;

    this.channel = null;
    this.model = null;

    if (channel) {
      await channel.close();
    }

    if (model) {
      await model.close();
    }
  }

  async isHealthy(): Promise<boolean> {
    if (!this.channel) return false;

    try {
      await this.channel.checkExchange(this.exchange);
      return true;
    } catch {
      return false;
    }
  }

  async publicar<TPayload>(event: IDomainEvent<TPayload>): Promise<void> {
    await this.ensureConnected();

    if (!this.channel) {
      throw new Error("RabbitMqEventBus não está conectado.");
    }

    const routingKey = event.name;
    const content = Buffer.from(JSON.stringify(event));

    const published = this.channel.publish(this.exchange, routingKey, content, {
      persistent: true,
      contentType: "application/json",
      timestamp: Date.now()
    });

    if (!published) {
      logger.warn("RabbitMQ publish buffer está cheio", {
        exchange: this.exchange,
        routingKey
      });
    }
  }

  private async ensureConnected(): Promise<void> {
    if (this.channel && this.model) {
      return;
    }

    await this.connectWithRetry();
  }

  private async connectWithRetry(): Promise<void> {
    let lastError: unknown = null;

    for (let attempt = 1; attempt <= this.maxConnectRetries; attempt += 1) {
      try {
        await this.connectOnce();

        logger.info("RabbitMQ conectado", {
          exchange: this.exchange,
          attempt
        });

        return;
      } catch (error) {
        lastError = error;

        logger.error("Falha ao conectar no RabbitMQ", {
          exchange: this.exchange,
          attempt,
          maxConnectRetries: this.maxConnectRetries,
          error
        });

        if (attempt === this.maxConnectRetries) {
          break;
        }

        const delayMs = Math.min(
          this.initialRetryDelayMs * 2 ** (attempt - 1),
          this.maxRetryDelayMs
        );

        await sleep(delayMs);
      }
    }

    throw new Error(
      `Não foi possível conectar ao RabbitMQ após ${this.maxConnectRetries} tentativas.`,
      { cause: lastError instanceof Error ? lastError : undefined }
    );
  }

  private async connectOnce(): Promise<void> {
    const model = await amqplib.connect(this.url);
    const channel = await model.createChannel();
    await channel.assertExchange(this.exchange, "topic", { durable: true });

    this.model = model;
    this.channel = channel;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
