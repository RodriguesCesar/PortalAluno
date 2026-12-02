import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { IUsuariosRepository } from '../domain/IUsuariosRepository';
import { Perfil } from '../domain/Usuario';

export type LoginCommand = {
  email: string;
  senha: string;
};

export type LoginResult = {
  token: string;
  perfil: Perfil;
  referenciaId: string;
};

const INVALID_CREDENTIALS_MESSAGE = 'Credenciais inválidas.';
const DUMMY_BCRYPT_HASH = '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

export class LoginCommandHandler {
  constructor(
    private readonly usuariosRepository: IUsuariosRepository,
    private readonly jwtSecret: string
  ) {}

  async executar(command: LoginCommand): Promise<LoginResult> {
    const usuario = await this.usuariosRepository.buscarPorEmail(command.email);
    const senhaHash = usuario?.senhaHash ?? DUMMY_BCRYPT_HASH;
    const senhaValida = await bcrypt.compare(command.senha, senhaHash);

    if (!usuario || !senhaValida) {
      throw new Error(INVALID_CREDENTIALS_MESSAGE);
    }

    const token = jwt.sign(
      {
        sub: usuario.id,
        perfil: usuario.perfil,
        referenciaId: usuario.referenciaId,
      },
      this.jwtSecret,
      { expiresIn: '8h' }
    );

    return { token, perfil: usuario.perfil, referenciaId: usuario.referenciaId };
  }
}
