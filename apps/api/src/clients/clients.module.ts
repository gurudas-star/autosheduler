import { Module } from '@nestjs/common';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { CrmModule } from '../crm/crm.module';
import { ClientsController } from './clients.controller';

@Module({
  imports: [WorkspacesModule, CrmModule],
  controllers: [ClientsController],
})
export class ClientsModule {}
