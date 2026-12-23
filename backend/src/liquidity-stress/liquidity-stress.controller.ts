import { Controller, Get } from '@nestjs/common';
import { LiquidityStressService } from './liquidity-stress.service';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('risk/liquidity-stress')
export class LiquidityStressController {
    constructor(private readonly liquidityStressService: LiquidityStressService) { }

    @Get()
    @RequirePermissions('RISK:VIEW')
    async getStressResults() {
        return this.liquidityStressService.calculateAllScenarios();
    }
}
