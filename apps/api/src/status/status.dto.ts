import { ApiProperty } from '@nestjs/swagger';

const COMPONENT_STATUS = ['operational', 'degraded', 'down', 'unknown'];

export class StatusPartDto {
  @ApiProperty({ enum: ['frontend', 'backend', 'database', 'service'] })
  part!: string;

  @ApiProperty({ enum: ['up', 'down', 'unknown'] })
  status!: string;

  @ApiProperty({ type: Number, nullable: true, example: 12 })
  latencyMs!: number | null;
}

export class StatusDayDto {
  @ApiProperty({ example: '2026-09-12' })
  date!: string;

  @ApiProperty({ type: Number, nullable: true, example: 100 })
  uptime!: number | null;

  @ApiProperty({ example: 0 })
  downMinutes!: number;
}

export class StatusComponentDto {
  @ApiProperty({ example: 'supplies' })
  id!: string;

  @ApiProperty({ example: 'Estoque e insumos' })
  name!: string;

  @ApiProperty({ enum: COMPONENT_STATUS })
  status!: string;

  @ApiProperty({ type: Number, nullable: true, example: 99.98 })
  uptime!: number | null;

  @ApiProperty({ type: [StatusPartDto] })
  parts!: StatusPartDto[];

  @ApiProperty({ type: [StatusDayDto], description: '90 dias, do mais antigo para hoje.' })
  days!: StatusDayDto[];
}

export class StatusIncidentDto {
  @ApiProperty({ example: 'supplies' })
  componentId!: string;

  @ApiProperty({ example: 'Estoque e insumos' })
  componentName!: string;

  @ApiProperty({ example: 'backend' })
  part!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  startedAt!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  endedAt!: string | null;

  @ApiProperty({ example: 38 })
  durationMinutes!: number;
}

export class StatusResponseDto {
  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'Nulo antes da primeira checagem.' })
  checkedAt!: string | null;

  @ApiProperty({ enum: COMPONENT_STATUS })
  overall!: string;

  @ApiProperty({ type: [StatusComponentDto] })
  components!: StatusComponentDto[];

  @ApiProperty({ type: [StatusIncidentDto], description: '20 mais recentes, abertos primeiro.' })
  incidents!: StatusIncidentDto[];
}
