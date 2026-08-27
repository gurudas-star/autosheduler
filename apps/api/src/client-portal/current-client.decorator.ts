import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { ClientJwtPayload } from '@agencyflow/shared';

export const CurrentClient = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): ClientJwtPayload => {
    const req = ctx.switchToHttp().getRequest<{ user: ClientJwtPayload }>();
    return req.user;
  },
);
