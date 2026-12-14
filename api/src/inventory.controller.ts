import {
  BadRequestException, Body, Controller, Delete, Get, HttpCode, Param,
  ParseIntPipe, Post, Put, Query, StreamableFile,
} from '@nestjs/common';
import { parseId } from './dictionaries';
import { InventoryService } from './inventory.service';

const routes = {
  products: 'products',
  files: 'product_files',
  movements: 'stock_movements',
} as const;

function tableFor(section: string) {
  if (!Object.hasOwn(routes, section)) throw new BadRequestException('Указан неизвестный раздел.');
  return routes[section as keyof typeof routes];
}

@Controller('inventory')
export class InventoryController {
  constructor(private readonly service: InventoryService) {}

  @Get('balances')
  balances() {
    return this.service.balances();
  }

  @Get('history')
  history(@Query('before') before?: string) {
    const cursor = before === undefined ? undefined : parseId(/^\d+$/.test(before) ? Number(before) : NaN);
    return this.service.history(cursor);
  }

  @Get('history/:id')
  historyEntry(@Param('id', ParseIntPipe) id: number) {
    return this.service.historyEntry(parseId(id));
  }

  @Get('files/:id/download')
  async download(@Param('id', ParseIntPipe) id: number) {
    const { data, filename } = await this.service.download(parseId(id));
    const encoded = encodeURIComponent(filename).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
    return new StreamableFile(data, {
      type: 'application/octet-stream',
      disposition: `attachment; filename*=UTF-8''${encoded}`,
      length: data.length,
    });
  }

  @Get(':section')
  list(@Param('section') section: string, @Query('status') status?: string) {
    return this.service.list(tableFor(section), status);
  }

  @Get(':section/:id')
  get(@Param('section') section: string, @Param('id', ParseIntPipe) id: number) {
    return this.service.get(tableFor(section), parseId(id));
  }

  @Post(':section')
  create(@Param('section') section: string, @Body() input: unknown) {
    return this.service.save(tableFor(section), null, input);
  }

  @Put(':section/:id')
  update(@Param('section') section: string, @Param('id', ParseIntPipe) id: number, @Body() input: unknown) {
    return this.service.save(tableFor(section), parseId(id), input);
  }

  @Delete(':section/:id')
  @HttpCode(204)
  archive(@Param('section') section: string, @Param('id', ParseIntPipe) id: number) {
    return this.service.archive(tableFor(section), parseId(id));
  }
}
