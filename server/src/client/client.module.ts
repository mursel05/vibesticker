import { Global, Module } from '@nestjs/common';
import { ClientIdentityService } from './client-identity.service.js';
import { ClientMiddleware } from './client.middleware.js';

@Global()
@Module({
  providers: [ClientIdentityService, ClientMiddleware],
  exports: [ClientIdentityService, ClientMiddleware],
})
export class ClientModule {}
