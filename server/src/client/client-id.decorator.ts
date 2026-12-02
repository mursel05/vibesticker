import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { ClientRequest } from './client.middleware.js';

export const ClientId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => context.switchToHttp().getRequest<ClientRequest>().clientId,
);

export const ClientIp = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => context.switchToHttp().getRequest<ClientRequest>().ip ?? 'unknown',
);
