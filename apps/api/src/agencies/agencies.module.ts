import { Module } from '@nestjs/common';
import { AgenciesService } from './agencies.service';
import { AgenciesController } from './agencies.controller';
import { AuditModule } from '../audit/audit.module';
import { DepartmentsModule } from '../departments/departments.module';

@Module({
  imports: [AuditModule, DepartmentsModule],
  controllers: [AgenciesController],
  providers: [AgenciesService],
  exports: [AgenciesService],
})
export class AgenciesModule {}
