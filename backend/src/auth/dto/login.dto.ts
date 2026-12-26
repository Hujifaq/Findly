import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: 'somchai@example.com' })
  email: string;

  @ApiProperty({ example: 'correct-horse-battery' })
  password: string;
}