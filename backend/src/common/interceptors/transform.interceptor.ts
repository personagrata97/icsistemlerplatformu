import { Injectable, NestInterceptor, ExecutionContext, CallHandler, StreamableFile } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Injectable()
export class TransformInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      map(data => this.transform(data, new WeakSet()))
    );
  }

  private transform(data: any, seen: WeakSet<object>): any {
    if (data === null || data === undefined) {
      return data;
    }

    if (
      Buffer.isBuffer(data) ||
      data instanceof StreamableFile ||
      data instanceof Uint8Array ||
      data instanceof RegExp ||
      Object.prototype.toString.call(data) === '[object Date]' ||
      (data && typeof data.getTime === 'function') ||
      (data && typeof data.pipe === 'function')
    ) {
      return data;
    }

    if (typeof data !== 'object') {
      return data;
    }

    if (seen.has(data)) {
      return data;
    }
    seen.add(data);

    // Handle Array
    if (Array.isArray(data)) {
      return data.map(item => this.transform(item, seen));
    }

    // Check if it's a Prisma Decimal object (keys: s, e, d)
    if (
      Object.prototype.hasOwnProperty.call(data, 's') &&
      Object.prototype.hasOwnProperty.call(data, 'e') &&
      Object.prototype.hasOwnProperty.call(data, 'd') &&
      Array.isArray(data.d)
    ) {
      return Number(data.toString ? data.toString() : data);
    }

    if (Object.keys(data).length === 0 && Object.getPrototypeOf(data) !== Object.prototype) {
      return data;
    }

    const result: any = {};
    for (const key in data) {
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        result[key] = this.transform(data[key], seen);
      }
    }
    return result;
  }
}
