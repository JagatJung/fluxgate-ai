import { Module } from '@nestjs/common';
import { PrismaCmsDocumentRepository } from './cms-document.repository.js';
import { IngestController } from './ingest.controller.js';
import { IngestService } from './ingest.service.js';

@Module({
  controllers: [IngestController],
  providers: [PrismaCmsDocumentRepository, IngestService],
  exports: [IngestService],
})
export class IngestModule {}
