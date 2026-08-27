import { BadRequestException } from '@nestjs/common';
import { ZodError, ZodTypeAny, z } from 'zod';

export function parseBody<T extends ZodTypeAny>(
  schema: T,
  body: unknown,
): z.output<T> {
  try {
    return schema.parse(body);
  } catch (err) {
    if (err instanceof ZodError) {
      const message = err.issues
        .map((i) => `${i.path.join('.') || 'body'}: ${i.message}`)
        .join('; ');
      throw new BadRequestException(message || 'Validation failed');
    }
    throw err;
  }
}
