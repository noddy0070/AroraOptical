import React, { useState,useEffect} from 'react';
import axios from 'axios';
import { api } from '@/lib/axios';
import { moveItem } from '@/lib/moveItem';

const CLOUDINARY_URL = 'https://api.cloudinary.com/v1_1/dohfbsepn/image/upload';
const CLOUDINARY_UPLOAD_PRESET = 'AroraOpticals'; // Set this in your Cloudinary dashboard.
// const CLOUDINARY_DELETE_URL = 'https://api.cloudinary.com/v1_1/dohfbsepn/image/destroy';
// const CLOUDINARY_API_SECRET = "mGc4mgrnhkCrBuvXaN2vFnt5f_s";
// const CLOUDINARY_API_KEY = '192436767777992';
import CollectionSvg from '../assets/images/icons/collectionSvg.svg'

const ImageUpload = ({uploadedImages, setUploadedImages, onImageRemove}) => {
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(null);
  const [dragIndex, setDragIndex] = useState(null);

  // The saved array order is the order shoppers see; the first image is the main one.
  const moveImage = (from, to) => setUploadedImages((prev) => moveItem(prev, from, to));

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
  
    if (files.length > 0) {
      setSelectedFiles((prevFiles) => [...prevFiles, ...files]);
      setUploadSuccess(null); // Reset success message
    }
  
    // Reset the input value to allow reselecting the same file
    e.target.value = '';
  };

  const handleRemoveImage = (index) => {
    const newFiles = [...selectedFiles];
    newFiles.splice(index, 1);
    setSelectedFiles(newFiles);
  };

  const extractPublicIdFromUrl=(url)=> {
  try {
    const urlObj = new URL(url);
    const parts = urlObj.pathname.split('/'); // Split by '/'
    const fileName = parts.pop(); // Get 't8jn7rgvzfpc5tuz2qx2.png'
    const publicId = fileName.replace(/\.[^/.]+$/, ''); // strip extension
    return publicId;
  } catch {
    return null;
  }

}


  const deleteImageFromCloudinary = async (image_url) => {
    try {
      const timestamp = Math.floor(Date.now() / 1000);
      const publicId= extractPublicIdFromUrl(image_url);
      // 🔍 Check if the server is reachable
      await api.get('/api/image/health').catch(() => {
        throw new Error('⚠️ Backend server is not running. Start the server before making requests.');
      });
      
      // 🔑 Fetch signature from your backend
      
      const signatureResponse = await api.post('/api/image/generate-signature', {
        public_id: publicId,
        timestamp,
      }, {
      });
  
      const { signature, api_key } = signatureResponse.data;
  
      if (!signature || !api_key) {
        alert('❌ Failed to get signature. Please check the server response.');
        return;
      }
  
      // 🗑️ Call Cloudinary's delete endpoint
      const formData = new FormData();
      formData.append('public_id', publicId);
      formData.append('timestamp', timestamp);
      formData.append('signature', signature);
      formData.append('api_key', api_key);
  
      const deleteResponse =await api.post('/api/image/delete-image', { public_id: publicId }, {
      });

      if (deleteResponse.data.result === 'ok') {
        alert('✅ Image deleted successfully!');
        setUploadedImages((prevImages) =>
          prevImages.filter((image) => image !== image_url)
        );
        setUploadSuccess("Image Deleted Successfully");
      } else {
        
        alert('❌ Failed to delete image.');
      }
    } catch (error) {
      console.error('Error deleting image:', error.response?.data || error.message);
      alert('Error deleting image. Check console for details.');
    }
  };

  const handleUpload = async () => {
    if (!selectedFiles.length) return alert('Please select images first!');

    setUploading(true);
    setUploadSuccess(null);
    const uploadedImagesList = [];

    try {
      for (const file of selectedFiles) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

        const response = await axios.post(CLOUDINARY_URL, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });

        uploadedImagesList.push(response.data.secure_url);
      }
      setUploadedImages((prevImages) => [...prevImages, ...uploadedImagesList]);
      setUploadSuccess('Images uploaded successfully!');
      setSelectedFiles([]); // Clear selected files after upload
    } catch (err) {
      console.error('Upload error details:', err.response?.data || err.message);
      alert(`Upload failed: ${err.response?.data?.error?.message || 'Please check your Cloudinary settings.'}`);
    } finally {
      setUploading(false);
    }
  };
  

  return (
    <div className=" bg-white text-black  rounded-[.5vw] flex flex-col gap-[1vw]">
      <h2 className="text-mediumText font-bold text-left">Upload Images</h2>
      <div className='flex flex-wrap gap-[1vw]'>
          {uploadedImages.length > 0 && (
            <div>
              <p className="text-smallText text-gray-500 font-bold text-left mb-[.5vw]">Uploaded Images</p>
              <p className="text-smallText text-gray-500 text-left mb-[.5vw]">
                Drag an image, or use the arrows, to change its position. The first image is the main one on the product page.
              </p>
              <div className="flex flex-wrap gap-[1vw]">
                {uploadedImages.map((image, index) => (
                  <div
                    key={image}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', image); // Firefox needs data to start a drag
                      setDragIndex(index);
                    }}
                    onDragOver={(e) => { if (dragIndex !== null) e.preventDefault(); }}
                    onDrop={(e) => {
                      e.preventDefault();
                      moveImage(dragIndex, index);
                      setDragIndex(null);
                    }}
                    onDragEnd={() => setDragIndex(null)}
                    className={`relative border-dashed border-2 rounded-[.5vw] cursor-move ${dragIndex === index ? 'opacity-40 border-blue-600' : 'border-gray-300'}`}
                  >
                    <img
                      src={image}
                      loading="lazy"
                      alt={`Uploaded ${index + 1}`}
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="w-[16.625vw] h-[14.875vw] object-cover rounded-[.5vw] clickable"
                    />
                    <button
                      onClick={() => onImageRemove ? onImageRemove(image) : setUploadedImages(prev => prev.filter(url => url !== image))}
                      className="absolute top-1 right-1 text-red-500 font-bold bg-white rounded-full w-[1.5vw] h-[1.5vw] shadow"
                    >
                      ×
                    </button>
                    <span className="absolute top-1 left-1 px-[.5vw] rounded-full bg-white shadow text-smallText font-bold">
                      {index === 0 ? '1 · Main' : index + 1}
                    </span>
                    <div className="absolute bottom-1 inset-x-1 flex justify-between">
                      {[
                        { label: 'Move earlier', symbol: '←', to: index - 1 },
                        { label: 'Move later', symbol: '→', to: index + 1 },
                      ].map(({ label, symbol, to }) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => moveImage(index, to)}
                          disabled={to < 0 || to >= uploadedImages.length}
                          aria-label={`${label}: image ${index + 1}`}
                          title={label}
                          className="w-[2vw] h-[2vw] rounded-full bg-white shadow font-bold disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          {symbol}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {selectedFiles.length > 0 && (
            <div>
              <p className="text-smallText text-gray-500 font-bold text-left mb-[.5vw]">Preview Images</p>
              <div className="flex flex-wrap  gap-[1vw]">
                {selectedFiles.map((file, index) => (
                  <div key={index} className="relative border-dashed border-2 border-gray-300 rounded-[.5vw]">
                    <img
                      src={URL.createObjectURL(file)}
                      loading="lazy"
                      alt="Preview"
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="w-[16.625vw] h-[14.875vw] object-cover rounded-[.5vw] clickable"
                    />
                    <button
                      onClick={() => handleRemoveImage(index)}
                      className="absolute top-1 right-1 flex items-center justify-center text-red-500 font-bold bg-white rounded-full  w-[1.5vw] h-[1.5vw] shadow"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        
        <div className='col-span-1 items-center justify-center'>
        <p className="text-smallText text-gray-500 font-bold text-left mb-[.5vw]">Upload Images</p>
        <div className="relative w-[16.625vw] h-[14.875vw] flex flex-col items-center justify-center bg-gray-100 rounded-[.5vw] border-dashed border-2 border-gray-300">
          <img 
            src={CollectionSvg} 
            className="w-[5vw] h-[5vw] rounded-[.5vw] mb-[.5vw] object-cover clickable"
            alt="Collection"
          />
          <p className='text-gray-500 text-smallText'>image upload</p>
          <input 
            type="file"
            multiple
            accept="image/*"
            onChange={handleFileChange}
            className="absolute top-0 left-0 w-full h-full opacity-0 cursor-pointer"
          />
        </div>
        </div>
      </div>

      <button
        onClick={handleUpload}
        disabled={uploading}
        className={`w-full py-2 rounded-lg text-white font-semibold ${uploading ? 'bg-gray-400' : 'bg-blue-600 hover:bg-blue-700'}`}
      >
        {uploading ? 'Uploading...' : 'Upload Images'}
      </button>

      {uploadSuccess && (
        <p className="text-green-600 text-center mt-4 font-medium">{uploadSuccess}</p>
      )}
      <p className='text-smallText font-roboto '>
      *You need to add at least 4 images. Pay attention to the quality of the pictures you add, comply with the background color standards. Pictures must be in certain dimensions. Notice that the product shows all the details*
      </p>
    </div>
  );
};

export default ImageUpload;
