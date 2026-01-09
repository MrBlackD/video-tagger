import prisma from './db';

export async function getAllTags() {
    return await prisma.tag.findMany({
        include: {
            _count: {
                select: { videos: true }
            }
        }
    });
}

export async function createTag(name: string, color?: string) {
    return await prisma.tag.create({
        data: { name, color },
    });
}

export async function updateTagColor(tagId: string, color: string) {
    return await prisma.tag.update({
        where: { id: tagId },
        data: { color },
    });
}

export async function addTagToVideo(videoId: string, tagId: string) {
    return await prisma.video.update({
        where: { id: videoId },
        data: {
            tags: {
                connect: { id: tagId },
            },
        },
    });
}

export async function removeTagFromVideo(videoId: string, tagId: string) {
    return await prisma.video.update({
        where: { id: videoId },
        data: {
            tags: {
                disconnect: { id: tagId },
            },
        },
    });
}

export async function deleteTag(tagId: string) {
    return await prisma.tag.delete({
        where: { id: tagId },
    });
}
