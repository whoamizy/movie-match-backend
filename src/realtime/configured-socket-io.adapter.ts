import { INestApplicationContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { ServerOptions } from 'socket.io';

export class ConfiguredSocketIoAdapter extends IoAdapter {
  constructor(
    app: INestApplicationContext,
    private readonly configService: ConfigService,
  ) {
    super(app);
  }

  createIOServer(port: number, options?: ServerOptions): unknown {
    const frontendOrigin =
      this.configService.get<string>('app.frontendOrigin') ??
      'http://localhost:3000';

    return super.createIOServer(port, {
      ...options,
      cors: {
        ...options?.cors,
        origin: frontendOrigin,
        credentials: true,
      },
    });
  }
}
