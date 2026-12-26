import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
    @ApiProperty({ example: 'somchai@example.com'})
    @IsEmail()
    email: string;

    @ApiProperty({ minLength: 12, maxLength: 128})
    @IsString()
    @MinLength(12)
    @MaxLength(128)
    password: string;

    @ApiProperty({ example: 'Somchai' })
    @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    name: string;
}