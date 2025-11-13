import * as Client from '@storacha/client'
import * as Signer from '@ucanto/principal/ed25519'

async function setup() {
  const email = process.argv[2] as `${string}@${string}`

  if (!email || !email.includes('@')) {
    console.error('❌ Email inválido!')
    console.log('Uso: npm run setup -- seu-email@example.com')
    process.exit(1)
  }

  console.log('🚀 Configurando Storacha...\n')

  // Gerar identidade
  const principal = await Signer.generate()
  console.log('🔑 Identidade gerada!')
  console.log('📧 DID:', principal.did())

  // Criar cliente SEM store (desabilita persistência local)
  const client = await Client.create({ 
    principal,
    store: undefined  // Desabilita o armazenamento local
  })

  // Fazer login
  console.log(`\n📬 Enviando email de verificação para: ${email}`)
  const account = await client.login(email)

  console.log('✅ Email enviado! Verifique sua caixa de entrada.')
  console.log('⏳ Aguardando confirmação...\n')

  await account.plan.wait()
  console.log('✅ Conta verificada!')

  // Criar space
  const space = await client.createSpace('storacha-production')
  await client.setCurrentSpace(space.did())
  console.log('📦 Space criado:', space.did())

  // Provisionar
  await account.provision(space.did())
  console.log('✅ Space provisionado!')

  // Salvar space
  await client.addSpace(await space.createAuthorization(client))

  // Exportar chave privada
  const privateKey = Signer.format(principal)
  
  console.log('\n' + '='.repeat(60))
  console.log('✅ SETUP CONCLUÍDO!')
  console.log('='.repeat(60))
  console.log('\nAdicione esta variável de ambiente:\n')
  console.log(`STORACHA_KEY="${privateKey}"`)
  console.log('\n' + '='.repeat(60))
  console.log('\n⚠️  IMPORTANTE: Guarde essa chave em segredo!')
  console.log('💡 Adicione no .env ou nas variáveis de ambiente do servidor')
  console.log('\nPróximo passo: npm start')
}

setup().catch(console.error)