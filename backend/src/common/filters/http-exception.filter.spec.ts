import { HttpException, HttpStatus } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AuditLogService } from '../logs/audit-log.service';
import { HttpExceptionFilter } from './http-exception.filter';
import * as fs from 'fs';

jest.mock('fs');

describe('HttpExceptionFilter', () => {
  let filter: HttpExceptionFilter;
  const createLog = jest.fn();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [HttpExceptionFilter, { provide: AuditLogService, useValue: { createLog } }],
    }).compile();

    filter = module.get<HttpExceptionFilter>(HttpExceptionFilter);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(filter).toBeDefined();
  });

  const mockResponse = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };

  const mockRequest = {
    url: '/test-url',
  };

  const mockArgumentsHost = {
    switchToHttp: jest.fn().mockReturnValue({
      getResponse: () => mockResponse,
      getRequest: () => mockRequest,
    }),
  } as any;

  it('should handle HttpException correctly', () => {
    const status = HttpStatus.BAD_REQUEST;
    const message = 'Bad Request Message';
    const exception = new HttpException(message, status);

    filter.catch(exception, mockArgumentsHost);

    expect(mockResponse.status).toHaveBeenCalledWith(status);
    expect(mockResponse.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: status,
        message: message,
        path: mockRequest.url,
      })
    );
  });

  it('should handle generic Error as Internal Server Error', () => {
    const exception = new Error('Generic error');
    const status = HttpStatus.INTERNAL_SERVER_ERROR;

    const loggerSpy = jest.spyOn((filter as any).logger, 'error').mockImplementation();
    filter.catch(exception, mockArgumentsHost);

    expect(mockResponse.status).toHaveBeenCalledWith(status);
    expect(loggerSpy).toHaveBeenCalledWith(
      expect.stringContaining('Generic error'),
      expect.anything()
    );
  });

  it('should translate 401 Unauthorized message', () => {
    const exception = new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED);
    filter.catch(exception, mockArgumentsHost);
    expect(mockResponse.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Oturumunuz sona erdi. Yeniden giriş yapın.',
      })
    );
  });

  it('should translate 403 Forbidden message', () => {
    const exception = new HttpException('Forbidden', HttpStatus.FORBIDDEN);
    filter.catch(exception, mockArgumentsHost);
    expect(mockResponse.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Bu işlem için yetkiniz yok. Gerekiyorsa sistem yöneticinize başvurun.',
      })
    );
  });

  it('should translate 429 Too Many Requests for ethics messages with actionable Turkish guidance', () => {
    mockRequest.url = '/api/v1/audit/ethics/query/TEST-CODE/message';
    const exception = new HttpException('ThrottlerException: Too Many Requests', HttpStatus.TOO_MANY_REQUESTS);
    filter.catch(exception, mockArgumentsHost);
    expect(mockResponse.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 429,
        message: 'Kısa sürede çok mesaj gönderdiniz. Bir dakika sonra yeniden deneyin.',
      })
    );
  });

  it('should translate generic 429 Too Many Requests with actionable Turkish guidance', () => {
    mockRequest.url = '/api/v1/other-endpoint';
    const exception = new HttpException('Too Many Requests', HttpStatus.TOO_MANY_REQUESTS);
    filter.catch(exception, mockArgumentsHost);
    expect(mockResponse.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 429,
        message: 'Kısa sürede çok işlem yaptınız. Bir dakika sonra yeniden deneyin.',
      })
    );
  });

  it('should handle object responses with array messages (validation errors)', () => {
    const messages = ['error 1', 'error 2'];
    const exception = new HttpException({ message: messages }, HttpStatus.BAD_REQUEST);
    
    filter.catch(exception, mockArgumentsHost);
    
    expect(mockResponse.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'error 1, error 2',
      })
    );
  });

  it('reddedilen isteği bir kez kaydeder, takip kodunu ve ekranın kendi isteklerini yazmaz', () => {
    const dene = (url: string, headers = {}) => filter.catch(new HttpException('Forbidden', HttpStatus.FORBIDDEN), {
      switchToHttp: () => ({ getResponse: () => mockResponse, getRequest: () => ({ url, method: 'GET', headers }) }),
    } as any);
    dene('/api/v1/risk/alerts');
    dene('/api/v1/risk/alerts');
    dene('/api/v1/logs', { 'x-arka-plan': '1' });
    dene('/api/v1/audit/ethics/query/GIZLI-KOD/message');
    expect(createLog).toHaveBeenCalledTimes(2);
    expect(createLog.mock.calls[0][0]).toMatchObject({ action: 'YETKISIZ_ERISIM', details: expect.stringContaining('/risk/alerts') });
    expect(JSON.stringify(createLog.mock.calls)).not.toContain('GIZLI-KOD');
  });
});
