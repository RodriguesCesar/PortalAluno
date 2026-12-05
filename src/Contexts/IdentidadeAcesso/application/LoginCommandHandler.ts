import bcrypt from 'bcryptjs';
import { IUsuariosRepository } from '../domain/IUsuariosRepository';
import { Perfil } from '../domain/Usuario';

export type LoginCommand = {
  email: string;
  senha: string;
};

export type AuthenticatedUser = {
  userId: string;
  perfil: Perfil;
  referenciaId: string;
};

const INVALID_CREDENTIALS_MESSAGE = 'Credenciais inválidas.';
const DUMMY_BCRYPT_HASH = '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

export class LoginCommandHandler {
  constructor(
    private readonly usuariosRepository: IUsuariosRepository,
    private readonly jwtSecret: string
  ) {
    if (!this.jwtSecret) {
      throw new Error('JWT secret não informado.');
    }
  }

  async executar(command: LoginCommand): Promise<AuthenticatedUser> {
    const usuario = await this.usuariosRepository.buscarPorEmail(command.email);
    const senhaHash = usuario?.senhaHash ?? DUMMY_BCRYPT_HASH;
    const senhaValida = await bcrypt.compare(command.senha, senhaHash);

    if (!usuario || !senhaValida) {
      throw new Error(INVALID_CREDENTIALS_MESSAGE);
    }

    return {
      userId: usuario.id,
      perfil: usuario.perfil,
      referenciaId: usuario.referenciaId
    };
  }
}
