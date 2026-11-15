// Thin WebAssembly bridge around the official Arm ASTC Encoder (Apache-2.0).
#include <cstdint>
#include <cstdlib>
#include <cstddef>
#include "astcenc.h"

static size_t g_output_size = 0;

extern "C" {

size_t astc_output_size() { return g_output_size; }

uint8_t* astc_compress_rgba(const uint8_t* rgba, int width, int height, float quality) {
    g_output_size = 0;
    if (!rgba || width < 1 || height < 1) return nullptr;

    astcenc_config config{};
    astcenc_error err = astcenc_config_init(
        ASTCENC_PRF_LDR, 6, 6, 1, quality, 0, &config
    );
    if (err != ASTCENC_SUCCESS) return nullptr;

    astcenc_context* context = nullptr;
    err = astcenc_context_alloc(&config, 1, &context, nullptr);
    if (err != ASTCENC_SUCCESS || !context) return nullptr;

    const size_t blocks_x = (static_cast<size_t>(width) + 5) / 6;
    const size_t blocks_y = (static_cast<size_t>(height) + 5) / 6;
    g_output_size = blocks_x * blocks_y * 16;
    auto* output = static_cast<uint8_t*>(std::malloc(g_output_size));
    if (!output) {
        astcenc_context_free(context);
        g_output_size = 0;
        return nullptr;
    }

    void* slices[1] = { const_cast<uint8_t*>(rgba) };
    astcenc_image image{};
    image.dim_x = static_cast<unsigned int>(width);
    image.dim_y = static_cast<unsigned int>(height);
    image.dim_z = 1;
    image.data_type = ASTCENC_TYPE_U8;
    image.data = slices;

    astcenc_swizzle swizzle{};
    swizzle.r = ASTCENC_SWZ_R;
    swizzle.g = ASTCENC_SWZ_G;
    swizzle.b = ASTCENC_SWZ_B;
    swizzle.a = ASTCENC_SWZ_A;

    err = astcenc_compress_image(context, &image, &swizzle, output, g_output_size, 0);
    astcenc_context_free(context);
    if (err != ASTCENC_SUCCESS) {
        std::free(output);
        g_output_size = 0;
        return nullptr;
    }
    return output;
}

}
