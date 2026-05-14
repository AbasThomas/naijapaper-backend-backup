import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../modules/ai/ai.service';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';

@WebSocketGateway({
  namespace: '/groups',
  cors: { origin: '*', credentials: true },
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;
  private readonly logger = new Logger(ChatGateway.name);
  private userSocketMap = new Map<string, string>(); // userId → socketId

  constructor(
    private jwtService: JwtService,
    private config: ConfigService,
    private prisma: PrismaService,
    private aiService: AiService,
    @InjectQueue('ai-moderation') private moderationQueue: Queue,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.headers.authorization?.replace('Bearer ', '');
      if (!token) return client.disconnect();

      const payload = this.jwtService.verify(token, {
        secret: this.config.get('JWT_ACCESS_SECRET'),
      });
      client.data.userId = payload.sub;
      this.userSocketMap.set(payload.sub, client.id);
      this.logger.log(`Client connected: ${payload.sub}`);
    } catch {
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    if (client.data.userId) {
      this.userSocketMap.delete(client.data.userId);
    }
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('joinRoom')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { groupId: string },
  ) {
    client.join(data.groupId);
    this.logger.log(`User ${client.data.userId} joined room ${data.groupId}`);
    return { joined: true };
  }

  @SubscribeMessage('leaveRoom')
  handleLeaveRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { groupId: string },
  ) {
    client.leave(data.groupId);
    return { left: true };
  }

  @SubscribeMessage('sendMessage')
  async handleMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { groupId: string; text: string; questionId?: string },
  ) {
    const userId = client.data.userId;
    if (!userId) return;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, avatarUrl: true },
    });

    // Persist message
    const message = await this.prisma.groupMessage.create({
      data: {
        groupId: data.groupId,
        senderId: userId,
        content: data.text,
        type: data.questionId ? 'QUESTION_CARD' : 'TEXT',
      },
    });

    const payload = {
      id: message.id,
      groupId: data.groupId,
      sender: user,
      content: data.text,
      type: message.type,
      createdAt: message.createdAt,
    };

    // Broadcast to room
    this.server.to(data.groupId).emit('message', payload);

    // Queue AI moderation
    await this.moderationQueue.add('moderate', {
      messageId: message.id,
      groupId: data.groupId,
      content: data.text,
    });

    return { sent: true };
  }

  @SubscribeMessage('typing')
  handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { groupId: string },
  ) {
    client.to(data.groupId).emit('userTyping', { userId: client.data.userId });
  }

  // Called by AI moderation worker to post fact-check corrections
  async postAiCorrection(groupId: string, correction: string, originalMessageId: string) {
    const botMessage = await this.prisma.groupMessage.create({
      data: {
        groupId,
        senderId: 'system',
        content: `📚 **AI Fact Check**: ${correction}`,
        type: 'AI_FACT_CHECK',
      },
    });

    this.server.to(groupId).emit('message', {
      id: botMessage.id,
      groupId,
      sender: { id: 'system', name: 'NaijaBot', avatarUrl: null },
      content: botMessage.content,
      type: 'AI_FACT_CHECK',
      replyTo: originalMessageId,
      createdAt: botMessage.createdAt,
    });
  }
}
