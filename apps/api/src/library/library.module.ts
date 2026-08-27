import { Module } from '@nestjs/common';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { LibraryController } from './library.controller';
import { LibraryService } from './library.service';

@Module({
  imports: [WorkspacesModule],
  controllers: [LibraryController],
  providers: [LibraryService],
})
export class LibraryModule {}
