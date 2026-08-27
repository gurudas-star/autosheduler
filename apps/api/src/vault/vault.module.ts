import { Module } from '@nestjs/common';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { VaultController } from './vault.controller';
import { VaultService } from './vault.service';

@Module({
  imports: [WorkspacesModule],
  controllers: [VaultController],
  providers: [VaultService],
})
export class VaultModule {}
