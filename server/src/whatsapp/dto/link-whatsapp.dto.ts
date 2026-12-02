import { Transform } from 'class-transformer';
import { IsOptional, Matches } from 'class-validator';

export class LinkWhatsappDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\D/g, '') : value))
  @Matches(/^\d{7,15}$/, { message: 'Enter your WhatsApp number with country code, 7–15 digits.' })
  phone?: string;
}
