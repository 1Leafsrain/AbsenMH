import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { Auth, type AuthContext, Roles } from '../auth/context.js';
import { id } from '../common/schemas.js';
import {
  type AgendaInput,
  agendaSchema,
  type AnnouncementInput,
  announcementSchema,
  type ListAgenda,
  listAgendaSchema,
  type ListAnnouncements,
  listAnnouncementsSchema,
  type NewAgendaInput,
  newAgendaSchema,
  removeAgendaSchema,
} from './bulletin.schemas.js';
import { BulletinService } from './bulletin.service.js';

const everyone = ['SCHOOL_ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN'] as const;

/** Announcements and agenda: everyone in the school reads, only administrators write. */
@Controller()
export class BulletinController {
  constructor(private readonly bulletin: BulletinService) {}

  @Roles(...everyone)
  @Get('bulletin')
  overview(@Auth() auth: AuthContext) {
    return this.bulletin.overview(auth);
  }

  @Roles(...everyone)
  @Get('announcements')
  announcements(@Auth() auth: AuthContext, @Query({ schema: listAnnouncementsSchema }) query: ListAnnouncements) {
    return this.bulletin.announcements(auth, query);
  }

  @Roles('SCHOOL_ADMIN')
  @Post('announcements')
  createAnnouncement(@Auth() auth: AuthContext, @Body({ schema: announcementSchema }) body: AnnouncementInput) {
    return this.bulletin.createAnnouncement(auth, body);
  }

  @Roles('SCHOOL_ADMIN')
  @Put('announcements/:id')
  replaceAnnouncement(
    @Auth() auth: AuthContext,
    @Param('id', { schema: id }) announcementId: string,
    @Body({ schema: announcementSchema }) body: AnnouncementInput,
  ) {
    return this.bulletin.replaceAnnouncement(auth, announcementId, body);
  }

  @Roles('SCHOOL_ADMIN')
  @Delete('announcements/:id')
  removeAnnouncement(@Auth() auth: AuthContext, @Param('id', { schema: id }) announcementId: string) {
    return this.bulletin.removeAnnouncement(auth, announcementId);
  }

  @Roles(...everyone)
  @Get('agenda-events')
  agenda(@Auth() auth: AuthContext, @Query({ schema: listAgendaSchema }) query: ListAgenda) {
    return this.bulletin.agenda(auth, query);
  }

  @Roles('SCHOOL_ADMIN')
  @Post('agenda-events')
  createEvent(@Auth() auth: AuthContext, @Body({ schema: newAgendaSchema }) body: NewAgendaInput) {
    return this.bulletin.createEvent(auth, body);
  }

  @Roles('SCHOOL_ADMIN')
  @Put('agenda-events/:id')
  replaceEvent(
    @Auth() auth: AuthContext,
    @Param('id', { schema: id }) eventId: string,
    @Body({ schema: agendaSchema }) body: AgendaInput,
  ) {
    return this.bulletin.replaceEvent(auth, eventId, body);
  }

  @Roles('SCHOOL_ADMIN')
  @Delete('agenda-events/:id')
  removeEvent(
    @Auth() auth: AuthContext,
    @Param('id', { schema: id }) eventId: string,
    @Query({ schema: removeAgendaSchema }) query: { series?: 'true' | 'false' },
  ) {
    return this.bulletin.removeEvent(auth, eventId, query.series === 'true');
  }
}
