import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../access/access.decorators';
import { StatusResponseDto } from './status.dto';
import { StatusService } from './status.service';

@ApiTags('status')
@Public()
@Controller('status')
export class StatusController {
  constructor(private readonly status: StatusService) {}

  @Get()
  @ApiOperation({ summary: 'Status público do portal e dos módulos (últimos 90 dias)' })
  @ApiResponse({ status: 200, type: StatusResponseDto })
  getStatus(): Promise<StatusResponseDto> {
    return this.status.getStatus();
  }
}
