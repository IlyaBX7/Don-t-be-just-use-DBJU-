-- AlterTable
ALTER TABLE `Booking` ADD COLUMN `careLimit` INTEGER NOT NULL DEFAULT 0,
    MODIFY `deliveryMethod` ENUM('PICKUP', 'COURIER', 'POST') NOT NULL,
    MODIFY `protection` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `Product` ADD COLUMN `itemValue` INTEGER NULL,
    ADD COLUMN `shippable` BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE `User` ADD COLUMN `safetyProfile` JSON NULL,
    ADD COLUMN `safetySignedAt` DATETIME(3) NULL,
    MODIFY `role` ENUM('USER', 'ADMIN', 'COURIER') NOT NULL DEFAULT 'USER';

-- CreateTable
CREATE TABLE `CheckAct` (
    `id` VARCHAR(191) NOT NULL,
    `bookingId` VARCHAR(191) NOT NULL,
    `kind` ENUM('OUTBOUND', 'RETURN') NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `photos` JSON NOT NULL,
    `video` VARCHAR(255) NULL,
    `checklist` JSON NOT NULL,
    `notes` VARCHAR(1000) NULL,
    `damageFound` BOOLEAN NOT NULL DEFAULT false,
    `trackingNumber` VARCHAR(40) NULL,
    `receiverVideo` VARCHAR(255) NULL,
    `senderSignedAt` DATETIME(3) NULL,
    `receiverSignedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `CheckAct_bookingId_kind_key`(`bookingId`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `CheckAct` ADD CONSTRAINT `CheckAct_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `Booking`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CheckAct` ADD CONSTRAINT `CheckAct_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- Оцінна вартість для наявних оголошень: за замовчуванням дорівнює заставі
UPDATE `Product` SET `itemValue` = `depositAmount` WHERE `itemValue` IS NULL;
