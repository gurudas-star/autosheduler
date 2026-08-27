import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  AddDepartmentMemberSchema,
  CreateDepartmentSchema,
  JwtPayload,
} from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { DepartmentsService } from './departments.service';

@Controller('departments')
@UseGuards(JwtAuthGuard)
export class DepartmentsController {
  constructor(private readonly departments: DepartmentsService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.departments.list(user.agencyId);
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  create(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(CreateDepartmentSchema, body);
    return this.departments.create(
      user.agencyId,
      user.sub,
      user.role,
      input,
    );
  }

  @Post(':id/members')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  addMember(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(AddDepartmentMemberSchema, body);
    return this.departments.addMember(
      user.agencyId,
      user.sub,
      user.role,
      id,
      input.userId,
    );
  }

  @Delete(':id/members/:userId')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  removeMember(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('userId') userId: string,
  ) {
    return this.departments.removeMember(
      user.agencyId,
      user.sub,
      user.role,
      id,
      userId,
    );
  }
}
