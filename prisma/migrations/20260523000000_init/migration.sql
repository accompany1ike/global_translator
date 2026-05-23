-- CreateTable
CREATE TABLE `users` (
    `id` VARCHAR(191) NOT NULL,
    `githubId` INTEGER NOT NULL,
    `githubLogin` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NULL,
    `avatarUrl` VARCHAR(191) NULL,
    `plan` ENUM('free', 'pro') NOT NULL DEFAULT 'free',
    `role` ENUM('user', 'admin') NOT NULL DEFAULT 'user',
    `openrouterApiKeyEncrypted` LONGTEXT NULL,
    `openrouterModel` VARCHAR(191) NOT NULL DEFAULT 'openai/gpt-4o-mini',
    `notifyEmail` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_githubId_key`(`githubId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `installations` (
    `id` VARCHAR(191) NOT NULL,
    `githubInstallationId` INTEGER NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `accountType` ENUM('User', 'Organization') NOT NULL,
    `accountLogin` VARCHAR(191) NOT NULL,
    `accountId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `installations_githubInstallationId_key`(`githubInstallationId`),
    INDEX `installations_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `repositories` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `installationId` VARCHAR(191) NOT NULL,
    `githubRepoId` INTEGER NOT NULL,
    `fullName` VARCHAR(191) NOT NULL,
    `githubInstallationId` INTEGER NOT NULL,
    `baselineLanguage` VARCHAR(191) NULL,
    `baselineFilePath` VARCHAR(191) NOT NULL DEFAULT 'README.zh-CN.md',
    `targetLanguages` JSON NOT NULL,
    `openrouterModel` VARCHAR(191) NULL,
    `configYaml` LONGTEXT NULL,
    `status` ENUM('pending_confirm', 'active', 'syncing', 'error', 'suspended') NOT NULL DEFAULT 'pending_confirm',
    `confirmedAt` DATETIME(3) NULL,
    `lastSyncedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `repositories_userId_idx`(`userId`),
    INDEX `repositories_status_idx`(`status`),
    UNIQUE INDEX `repositories_githubRepoId_githubInstallationId_key`(`githubRepoId`, `githubInstallationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `translation_blocks` (
    `id` VARCHAR(191) NOT NULL,
    `repositoryId` VARCHAR(191) NOT NULL,
    `branch` VARCHAR(191) NOT NULL,
    `blockId` VARCHAR(191) NOT NULL,
    `sourceHash` VARCHAR(191) NOT NULL,
    `targetLang` VARCHAR(191) NOT NULL,
    `translatedContent` LONGTEXT NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `translation_blocks_repositoryId_branch_idx`(`repositoryId`, `branch`),
    INDEX `translation_blocks_expiresAt_idx`(`expiresAt`),
    UNIQUE INDEX `translation_blocks_repositoryId_branch_blockId_targetLang_key`(`repositoryId`, `branch`, `blockId`, `targetLang`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sync_jobs` (
    `id` VARCHAR(191) NOT NULL,
    `repositoryId` VARCHAR(191) NOT NULL,
    `branch` VARCHAR(191) NOT NULL,
    `commitSha` VARCHAR(191) NOT NULL,
    `triggerEvent` VARCHAR(191) NOT NULL,
    `status` ENUM('pending', 'running', 'success', 'failed') NOT NULL DEFAULT 'pending',
    `blocksTranslated` INTEGER NOT NULL DEFAULT 0,
    `blocksSkipped` INTEGER NOT NULL DEFAULT 0,
    `blocksFailed` INTEGER NOT NULL DEFAULT 0,
    `errorMessage` LONGTEXT NULL,
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `sync_jobs_repositoryId_status_idx`(`repositoryId`, `status`),
    UNIQUE INDEX `sync_jobs_repositoryId_branch_commitSha_key`(`repositoryId`, `branch`, `commitSha`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `webhook_deliveries` (
    `id` VARCHAR(191) NOT NULL,
    `deliveryId` VARCHAR(191) NOT NULL,
    `event` VARCHAR(191) NOT NULL,
    `processed` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `webhook_deliveries_deliveryId_key`(`deliveryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `installations` ADD CONSTRAINT `installations_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `repositories` ADD CONSTRAINT `repositories_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `repositories` ADD CONSTRAINT `repositories_installationId_fkey` FOREIGN KEY (`installationId`) REFERENCES `installations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `translation_blocks` ADD CONSTRAINT `translation_blocks_repositoryId_fkey` FOREIGN KEY (`repositoryId`) REFERENCES `repositories`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sync_jobs` ADD CONSTRAINT `sync_jobs_repositoryId_fkey` FOREIGN KEY (`repositoryId`) REFERENCES `repositories`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
