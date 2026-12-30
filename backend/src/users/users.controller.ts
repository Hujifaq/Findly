import { Controller, Get, UseGuards, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { UsersService } from './users.service.js';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Roles('admin')
  findAll() {
    return this.users.findAll();
  }

  @Patch(':id/unlock')
  @Roles('admin')
  unlock(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.unlock(id);
  }
}