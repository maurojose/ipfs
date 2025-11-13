import 'dotenv/config'
import express from 'express'
import multer from 'multer'
import * as Client from '@storacha/client'
import * as Signer from '@ucanto/principal/ed25519'
import { filesFromPaths } from 'files-from-path'
import * as fs from 'fs/promises'
import * as path from 'path'

const app = express()
const upload = multer({ dest: 'uploads/' })

class StorachaService {
  private client: any
  private initialized = false

  async initialize() {
    if (this.initialized) return

    const privateKey = process.env.STORACHA_KEY
    if (!privateKey) {
      throw new Error('STORACHA_KEY não configurada nas variáveis de ambiente')
    }

    const principal = Signer.parse(privateKey)
    this.client = await Client.create({ principal })

    const spaces = this.client.spaces()
    if (spaces.length === 0) {
      throw new Error('Nenhum space encontrado. Execute o setup primeiro.')
    }

    await this.client.setCurrentSpace(spaces[0].did())
    this.initialized = true
    console.log('✅ Storacha inicializado!')
  }

  async uploadFiles(filePaths: string[]): Promise<{ cid: string; urls: string[] }> {
    await this.initialize()

    const files = await filesFromPaths(filePaths)
    const cid = await this.client.uploadDirectory(files)

    const urls = filePaths.map(filePath => {
      const fileName = path.basename(filePath)
      return `https://w3s.link/ipfs/${cid}/${fileName}`
    })

    return { cid: cid.toString(), urls }
  }
}

const storacha = new StorachaService()

// Middleware para JSON
app.use(express.json())

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'storacha-api' })
})

// Upload de um único arquivo
app.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Nenhum arquivo enviado' })
    }

    const result = await storacha.uploadFiles([req.file.path])
    
    await fs.unlink(req.file.path)

    res.json({
      success: true,
      cid: result.cid,
      url: result.urls[0],
      filename: req.file.originalname
    })
  } catch (error: any) {
    console.error('Erro no upload:', error)
    res.status(500).json({ error: error.message })
  }
})

// Upload de múltiplos arquivos
app.post('/upload-multiple', upload.array('files', 10), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'Nenhum arquivo enviado' })
    }

    const files = req.files as Express.Multer.File[]
    const filePaths = files.map(f => f.path)

    const result = await storacha.uploadFiles(filePaths)

    for (const file of files) {
      await fs.unlink(file.path)
    }

    res.json({
      success: true,
      cid: result.cid,
      files: files.map((file, index) => ({
        filename: file.originalname,
        url: result.urls[index]
      }))
    })
  } catch (error: any) {
    console.error('Erro no upload múltiplo:', error)
    res.status(500).json({ error: error.message })
  }
})

const PORT = process.env.PORT || 3000

app.listen(PORT, () => {
  console.log(`🚀 API rodando na porta ${PORT}`)
  console.log(`📡 Endpoints disponíveis:`)
  console.log(`   GET  http://localhost:${PORT}/health`)
  console.log(`   POST http://localhost:${PORT}/upload`)
  console.log(`   POST http://localhost:${PORT}/upload-multiple`)
})