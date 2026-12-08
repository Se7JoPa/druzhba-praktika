import {
  Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query,
} from '@nestjs/common';
import { getDictionary, parseId } from './dictionaries';
import { DictionariesService } from './dictionaries.service';

@Controller('dictionaries/:dictionary')
export class DictionariesController {
  constructor(private readonly service: DictionariesService) {}

  @Get()
  list(@Param('dictionary') dictionary: string, @Query('status') status?: string) {
    return this.service.list(getDictionary(dictionary), status);
  }

  @Get(':id')
  get(@Param('dictionary') dictionary: string, @Param('id', ParseIntPipe) id: number) {
    return this.service.get(getDictionary(dictionary), parseId(id));
  }

  @Post()
  create(@Param('dictionary') dictionary: string, @Body() input: unknown) {
    return this.service.save(getDictionary(dictionary), null, input);
  }

  @Put(':id')
  update(
    @Param('dictionary') dictionary: string,
    @Param('id', ParseIntPipe) id: number,
    @Body() input: unknown,
  ) {
    return this.service.save(getDictionary(dictionary), parseId(id), input);
  }

  @Delete(':id')
  @HttpCode(204)
  archive(@Param('dictionary') dictionary: string, @Param('id', ParseIntPipe) id: number) {
    return this.service.archive(getDictionary(dictionary), parseId(id));
  }
}
