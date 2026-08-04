import { Injectable } from '@nestjs/common';
import { Prisma, SesionUsuario } from '@prisma/client';
import { ResultadoPaginado } from '../../../comun/dto/resultado-paginado';
import { PrismaServicio } from '../../../comun/prisma/prisma.servicio';
import {
  DatosCrearSesion,
  FiltrosSesion,
  SesionConUsuario,
  SesionRepositorio,
} from '../dominio/sesion.repositorio';

const USUARIO = {
  select: { id: true, nombreCompleto: true, correo: true, rol: true },
} as const;

@Injectable()
export class SesionRepositorioPrisma implements SesionRepositorio {
  constructor(private readonly prisma: PrismaServicio) {}

  async crear(datos: DatosCrearSesion): Promise<SesionUsuario> {
    return this.prisma.sesionUsuario.create({
      data: {
        usuarioId: datos.usuarioId,
        expiraEn: datos.expiraEn,
        // El agente de usuario puede ser muy largo; la columna admite 300.
        agenteUsuario: datos.agenteUsuario?.slice(0, 300) ?? null,
        direccionIp: datos.direccionIp?.slice(0, 45) ?? null,
      },
    });
  }

  async buscarVigente(id: string): Promise<SesionUsuario | null> {
    return this.prisma.sesionUsuario.findFirst({
      where: {
        id,
        revocadaEn: null,
        // Aunque el propio JWT ya lleva expiracion, se comprueba tambien aqui:
        // la sesion es la fuente de verdad y no debe sobrevivir al token.
        expiraEn: { gt: new Date() },
      },
    });
  }

  async listar(filtros: FiltrosSesion): Promise<ResultadoPaginado<SesionConUsuario>> {
    const condiciones: Prisma.SesionUsuarioWhereInput = {
      ...(filtros.usuarioId && { usuarioId: filtros.usuarioId }),
      ...(filtros.soloActivas && {
        revocadaEn: null,
        expiraEn: { gt: new Date() },
      }),
    };

    const [registros, total] = await this.prisma.$transaction([
      this.prisma.sesionUsuario.findMany({
        where: condiciones,
        include: { usuario: USUARIO },
        orderBy: { ultimaActividad: 'desc' },
        skip: filtros.saltar,
        take: filtros.limite,
      }),
      this.prisma.sesionUsuario.count({ where: condiciones }),
    ]);

    return new ResultadoPaginado(registros, total, filtros.pagina, filtros.limite);
  }

  async revocar(
    id: string,
    revocadaPorId: string | null,
  ): Promise<SesionUsuario | null> {
    // `revocadaEn: null` en el WHERE hace la operacion idempotente y preserva
    // la marca original: revocar dos veces no reescribe quien lo hizo primero.
    const resultado = await this.prisma.sesionUsuario.updateMany({
      where: { id, revocadaEn: null },
      data: { revocadaEn: new Date(), revocadaPorId },
    });

    if (resultado.count === 0) {
      return this.prisma.sesionUsuario.findUnique({ where: { id } });
    }

    return this.prisma.sesionUsuario.findUnique({ where: { id } });
  }

  async revocarTodasDeUsuario(
    usuarioId: string,
    revocadaPorId: string | null,
  ): Promise<number> {
    const resultado = await this.prisma.sesionUsuario.updateMany({
      where: { usuarioId, revocadaEn: null, expiraEn: { gt: new Date() } },
      data: { revocadaEn: new Date(), revocadaPorId },
    });

    return resultado.count;
  }

  async registrarActividad(id: string): Promise<void> {
    // updateMany y no update: si la sesion desaparecio, no debe lanzar. Esta
    // escritura ocurre en cada peticion y nunca debe hacerla fallar.
    await this.prisma.sesionUsuario.updateMany({
      where: { id },
      data: { ultimaActividad: new Date() },
    });
  }

  async purgarVencidas(diasAntiguedad: number): Promise<number> {
    const limite = new Date(Date.now() - diasAntiguedad * 86_400_000);

    const resultado = await this.prisma.sesionUsuario.deleteMany({
      where: { expiraEn: { lt: limite } },
    });

    return resultado.count;
  }
}
