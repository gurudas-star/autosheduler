import { Module } from '@nestjs/common';
import { AiService } from './ai.service';
import { AiController } from './ai.controller';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { AuditModule } from '../audit/audit.module';
import { AiQualityService } from './qa/ai-quality.service';
import { StubAiQualityProvider } from './qa/stub-ai-quality.provider';
import { VllmAiQualityProvider } from './qa/vllm-ai-quality.provider';

@Module({
  imports: [WorkspacesModule, AuditModule],
  controllers: [AiController],
  providers: [
    AiService,
    AiQualityService,
    StubAiQualityProvider,
    VllmAiQualityProvider,
  ],
  exports: [AiService, AiQualityService],
})
export class AiModule {}
